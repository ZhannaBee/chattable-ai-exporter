"""Generate crisp anti-aliased ChatTable PNG icons (16, 32, 48, 128) using Python stdlib only."""

from pathlib import Path
import struct
import zlib

OUT_DIR = Path(__file__).resolve().parent.parent / "extension" / "icons"


def png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)


def encode_png_rgba(width: int, height: int, rgba_rows: list[bytes]) -> bytes:
    raw = b"".join(b"\x00" + row for row in rgba_rows)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", zlib.compress(raw, level=9))
        + png_chunk(b"IEND", b"")
    )


def sample_icon(u: float, v: float) -> tuple[float, float, float, float]:
    """Sample RGBA in normalized [0, 1] x [0, 1] coordinates (emerald rounded square + white table grid)."""
    # Rounded square SDF
    margin = 0.06
    radius = 0.22
    cx, cy = abs(u - 0.5), abs(v - 0.5)
    hx, hy = 0.5 - margin - radius, 0.5 - margin - radius
    dx = max(cx - hx, 0.0)
    dy = max(cy - hy, 0.0)
    dist = (dx * dx + dy * dy) ** 0.5 - radius
    if dist > 0.0:
        return (0.0, 0.0, 0.0, 0.0)

    # Diagonal emerald-to-teal gradient background
    t = 0.5 * u + 0.5 * v
    bg_r = 16 * (1 - t) + 13 * t     # #107c41 -> #0d9488
    bg_g = 124 * (1 - t) + 148 * t
    bg_b = 65 * (1 - t) + 136 * t

    # Crisp table glyph inside [0.22..0.78] x [0.24..0.76]
    in_table = 0.22 <= u <= 0.78 and 0.24 <= v <= 0.76
    if in_table:
        # Outer border + header band + inner grid lines
        border_w = 0.055
        grid_w = 0.042
        on_outer = (
            u <= 0.22 + border_w
            or u >= 0.78 - border_w
            or v <= 0.24 + border_w
            or v >= 0.76 - border_w
        )
        in_header = v <= 0.40
        on_row_line = abs(v - 0.58) <= grid_w * 0.5
        on_col_line = abs(u - 0.46) <= grid_w * 0.5 and v > 0.40

        if on_outer or on_row_line or on_col_line:
            return (255.0, 255.0, 255.0, 255.0)
        if in_header:
            return (236.0, 253.0, 245.0, 255.0)

    return (bg_r, bg_g, bg_b, 255.0)


def render_icon(size: int) -> bytes:
    ss = 4  # 4x4 supersampling for clean anti-aliased edges
    rows: list[bytes] = []
    for y in range(size):
        row = bytearray()
        for x in range(size):
            r_acc = g_acc = b_acc = a_acc = 0.0
            for sy in range(ss):
                for sx in range(ss):
                    u = (x + (sx + 0.5) / ss) / size
                    v = (y + (sy + 0.5) / ss) / size
                    r, g, b, a = sample_icon(u, v)
                    # Premultiplied alpha accumulation
                    alpha_f = a / 255.0
                    r_acc += r * alpha_f
                    g_acc += g * alpha_f
                    b_acc += b * alpha_f
                    a_acc += a
            samples = ss * ss
            a_out = a_acc / samples
            if a_out > 0.0:
                af = a_out / 255.0
                r_out = min(255, max(0, round((r_acc / samples) / af)))
                g_out = min(255, max(0, round((g_acc / samples) / af)))
                b_out = min(255, max(0, round((b_acc / samples) / af)))
            else:
                r_out = g_out = b_out = 0
            row.extend((r_out, g_out, b_out, min(255, max(0, round(a_out)))))
        rows.append(bytes(row))
    return encode_png_rgba(size, size, rows)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for size in (16, 32, 48, 128):
        out_path = OUT_DIR / f"icon{size}.png"
        out_path.write_bytes(render_icon(size))
        print(f"Generated {out_path.name} ({out_path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
