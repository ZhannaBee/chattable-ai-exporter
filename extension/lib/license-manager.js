/**
 * ChatTable — Serverless Free / Pro Monetization & Gumroad License Manager
 * - Free Tier: Unlimited Markdown copy/export, unlimited single-table CSV, 3 Excel (.xlsx) exports/day
 * - Pro Tier ($9 one-time via Gumroad): Unlimited .xlsx, multi-sheet .xlsx workbook, JSON export
 * - Verifies license keys against official POST https://api.gumroad.com/v2/licenses/verify
 * - Caches license & daily quota in chrome.storage.local with offline test mode & failure fallback
 */
(function (root) {
  'use strict';

  const ns = (root.ChatTable = root.ChatTable || {});

  const CONFIG = {
    GUMROAD_VERIFY_URL: 'https://api.gumroad.com/v2/licenses/verify',
    // Replace with your live Gumroad Product ID before publishing Pro purchases
    GUMROAD_PRODUCT_ID: 'chattable-pro-exporter',
    GUMROAD_CHECKOUT_URL: 'https://gumroad.com/l/chattable-pro',
    FREE_DAILY_XLSX_LIMIT: 3,
    OFFLINE_GRACE_MS: 30 * 24 * 60 * 60 * 1000, // 30 days grace for cached Pro licenses on network errors
    OFFLINE_TEST_KEYS: ['CHATTABLE-PRO-TEST-2026', 'CHATTABLE-DEMO-PRO'],
    STORAGE_KEYS: {
      LICENSE: 'chattable_license_v1',
      QUOTA: 'chattable_daily_quota_v1',
      THEME: 'chattable_theme_v1'
    }
  };

  function getLocalDateKey(now) {
    const d = now instanceof Date ? now : new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function maskLicenseKey(key) {
    const clean = String(key || '').trim();
    if (clean.length <= 8) return '****';
    return clean.slice(0, 4) + '-****-' + clean.slice(-4);
  }

  function createDefaultStorageAdapter() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      return {
        get(keys) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.get(keys, (res) => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve(res || {});
              }
            });
          });
        },
        set(items) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.set(items, () => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve();
              }
            });
          });
        },
        remove(keys) {
          return new Promise((resolve, reject) => {
            chrome.storage.local.remove(keys, () => {
              if (chrome.runtime && chrome.runtime.lastError) {
                reject(new Error(chrome.runtime.lastError.message));
              } else {
                resolve();
              }
            });
          });
        }
      };
    }

    // In-memory fallback (for non-extension environments or tests)
    const mem = Object.create(null);
    return {
      async get(keys) {
        const keyList = Array.isArray(keys) ? keys : [keys];
        const out = {};
        for (const k of keyList) {
          if (k in mem) out[k] = mem[k];
        }
        return out;
      },
      async set(items) {
        Object.assign(mem, items);
      },
      async remove(keys) {
        const keyList = Array.isArray(keys) ? keys : [keys];
        for (const k of keyList) delete mem[k];
      }
    };
  }

  function createLicenseManager(deps) {
    const opts = deps || {};
    const storage = opts.storage || createDefaultStorageAdapter();
    const fetchFn = opts.fetchFn || (typeof fetch === 'function' ? fetch.bind(root) : null);
    const nowFn = opts.nowFn || (() => new Date());
    const productId = opts.productId || CONFIG.GUMROAD_PRODUCT_ID;

    async function getLicenseState() {
      const data = await storage.get([CONFIG.STORAGE_KEYS.LICENSE]);
      const cached = data[CONFIG.STORAGE_KEYS.LICENSE];
      if (!cached || cached.tier !== 'pro') {
        return {
          tier: 'free',
          active: false,
          mode: 'free',
          maskedKey: '',
          verifiedAt: null,
          email: ''
        };
      }
      return {
        tier: 'pro',
        active: true,
        mode: cached.mode || 'gumroad',
        maskedKey: cached.maskedKey || maskLicenseKey(cached.licenseKey),
        licenseKey: cached.licenseKey || '',
        verifiedAt: cached.verifiedAt || null,
        lastCheckedAt: cached.lastCheckedAt || cached.verifiedAt || null,
        email: cached.email || ''
      };
    }

    async function getDailyQuota() {
      const today = getLocalDateKey(nowFn());
      const data = await storage.get([CONFIG.STORAGE_KEYS.QUOTA]);
      const rec = data[CONFIG.STORAGE_KEYS.QUOTA];
      const used = rec && rec.date === today ? Math.max(0, Number(rec.xlsxUsed || 0)) : 0;
      const limit = CONFIG.FREE_DAILY_XLSX_LIMIT;
      return {
        date: today,
        used,
        limit,
        remaining: Math.max(0, limit - used)
      };
    }

    async function recordDailyXlsxExport() {
      const today = getLocalDateKey(nowFn());
      const current = await getDailyQuota();
      const nextUsed = current.used + 1;
      await storage.set({
        [CONFIG.STORAGE_KEYS.QUOTA]: {
          date: today,
          xlsxUsed: nextUsed
        }
      });
      return {
        date: today,
        used: nextUsed,
        limit: CONFIG.FREE_DAILY_XLSX_LIMIT,
        remaining: Math.max(0, CONFIG.FREE_DAILY_XLSX_LIMIT - nextUsed)
      };
    }

    /**
     * Check whether a feature is permitted under current Free / Pro tier.
     * Features:
     * - 'markdown_copy' | 'markdown_export' | 'csv_single': always allowed
     * - 'xlsx_single': allowed for Pro, or Free when daily used < 3
     * - 'xlsx_multisheet' | 'json_export': Pro only
     */
    async function checkFeatureAccess(feature) {
      const license = await getLicenseState();
      const quota = await getDailyQuota();

      if (feature === 'markdown_copy' || feature === 'markdown_export' || feature === 'csv_single') {
        return { allowed: true, tier: license.tier, unlimited: true, ...quota };
      }

      if (license.tier === 'pro') {
        return { allowed: true, tier: 'pro', unlimited: true, ...quota };
      }

      if (feature === 'xlsx_single') {
        if (quota.used < quota.limit) {
          return {
            allowed: true,
            tier: 'free',
            unlimited: false,
            ...quota
          };
        }
        return {
          allowed: false,
          tier: 'free',
          reason: 'daily_limit_reached',
          message: 'You have used all 3 free Excel (.xlsx) exports for today. Upgrade to Pro for unlimited exports.',
          ...quota
        };
      }

      if (feature === 'xlsx_multisheet' || feature === 'json_export') {
        return {
          allowed: false,
          tier: 'free',
          reason: 'pro_required',
          message:
            feature === 'xlsx_multisheet'
              ? 'Multi-sheet Excel workbook export requires ChatTable Pro ($9 one-time).'
              : 'JSON conversation export requires ChatTable Pro ($9 one-time).',
          ...quota
        };
      }

      return { allowed: false, tier: license.tier, reason: 'unknown_feature', ...quota };
    }

    /**
     * Verify a Gumroad license key via POST https://api.gumroad.com/v2/licenses/verify.
     * Supports offline test keys / explicit offlineTestMode, and caches verified Pro state.
     * Includes graceful failure fallback for previously verified cached licenses.
     */
    async function verifyLicenseKey(rawKey, verifyOpts) {
      const options = verifyOpts || {};
      const licenseKey = String(rawKey || '').trim();
      if (!licenseKey) {
        return { ok: false, error: 'empty_key', message: 'Please enter a Gumroad license key.' };
      }

      const nowIso = nowFn().toISOString();
      const upperKey = licenseKey.toUpperCase();

      // Offline Test Mode (explicit flag or built-in demo test key)
      if (options.offlineTestMode === true || CONFIG.OFFLINE_TEST_KEYS.includes(upperKey)) {
        const record = {
          tier: 'pro',
          licenseKey: upperKey,
          maskedKey: maskLicenseKey(upperKey),
          mode: 'offline_test',
          verifiedAt: nowIso,
          lastCheckedAt: nowIso,
          email: 'offline-test@chattable.local'
        };
        await storage.set({ [CONFIG.STORAGE_KEYS.LICENSE]: record });
        return {
          ok: true,
          tier: 'pro',
          mode: 'offline_test',
          fallback: false,
          license: record,
          message: 'Pro unlocked in Offline Test Mode.'
        };
      }

      if (!fetchFn) {
        return handleNetworkFallback(licenseKey, 'fetch_unavailable');
      }

      const body = new URLSearchParams({
        product_id: options.productId || productId,
        license_key: licenseKey,
        increment_uses_count: options.incrementUses === false ? 'false' : 'true'
      });

      let response;
      try {
        response = await fetchFn(CONFIG.GUMROAD_VERIFY_URL, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: body.toString()
        });
      } catch (err) {
        return handleNetworkFallback(licenseKey, 'network_error', err);
      }

      if (response.status >= 500) {
        return handleNetworkFallback(licenseKey, 'server_error');
      }

      let payload;
      try {
        payload = await response.json();
      } catch (_) {
        return handleNetworkFallback(licenseKey, 'invalid_json');
      }

      if (!response.ok || !payload || payload.success !== true) {
        return {
          ok: false,
          error: 'invalid_license',
          message: (payload && payload.message) || 'Invalid Gumroad license key. Please double-check and try again.'
        };
      }

      const purchase = payload.purchase || {};
      if (purchase.refunded || purchase.chargebacked || purchase.disputed) {
        await deactivateLicense();
        return {
          ok: false,
          error: 'license_revoked',
          message: 'This license key has been refunded or disputed and is no longer active.'
        };
      }

      const record = {
        tier: 'pro',
        licenseKey,
        maskedKey: maskLicenseKey(licenseKey),
        mode: 'gumroad',
        verifiedAt: nowIso,
        lastCheckedAt: nowIso,
        email: purchase.email || '',
        uses: payload.uses || 1
      };
      await storage.set({ [CONFIG.STORAGE_KEYS.LICENSE]: record });

      return {
        ok: true,
        tier: 'pro',
        mode: 'gumroad',
        fallback: false,
        license: record,
        message: 'ChatTable Pro activated! All unlimited features are now unlocked.'
      };
    }

    async function handleNetworkFallback(attemptedKey, errorCode) {
      const existing = await getLicenseState();
      if (existing.active && existing.verifiedAt) {
        const ageMs = nowFn().getTime() - new Date(existing.verifiedAt).getTime();
        const sameKey = !attemptedKey || !existing.licenseKey || existing.licenseKey === attemptedKey;
        if (sameKey && ageMs >= 0 && ageMs <= CONFIG.OFFLINE_GRACE_MS) {
          return {
            ok: true,
            tier: 'pro',
            mode: existing.mode,
            fallback: true,
            reason: 'offline_cache_grace',
            license: existing,
            message: 'Offline mode: keeping your cached ChatTable Pro license active.'
          };
        }
      }

      return {
        ok: false,
        error: errorCode || 'network_error',
        fallback: false,
        message: 'Could not reach Gumroad to verify your license. Check your internet connection or use Offline Test Mode.'
      };
    }

    async function deactivateLicense() {
      await storage.remove([CONFIG.STORAGE_KEYS.LICENSE]);
      return { ok: true, tier: 'free' };
    }

    async function getStatusSnapshot() {
      const [license, quota] = await Promise.all([getLicenseState(), getDailyQuota()]);
      return {
        tier: license.tier,
        isPro: license.tier === 'pro',
        license,
        quota,
        checkoutUrl: CONFIG.GUMROAD_CHECKOUT_URL,
        offlineTestKeyHint: CONFIG.OFFLINE_TEST_KEYS[0]
      };
    }

    return {
      CONFIG,
      getLicenseState,
      getDailyQuota,
      recordDailyXlsxExport,
      checkFeatureAccess,
      verifyLicenseKey,
      deactivateLicense,
      getStatusSnapshot
    };
  }

  // Default singleton instance bound to chrome.storage.local (or memory fallback)
  const defaultInstance = createLicenseManager();

  ns.LicenseManager = Object.assign(defaultInstance, {
    createLicenseManager,
    getLocalDateKey,
    maskLicenseKey,
    CONFIG
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
