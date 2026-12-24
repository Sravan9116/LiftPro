r"""
LAVISH — Procedural PBR Texture & HDRI Studio Generator
Generates seamless 512x512 Albedo, Normal, Roughness, Metallic, and AO maps
(saved as PNG for Blender embedding and mipmapped KTX2 for WebGL2 KTX2Loader),
plus 4 Radiance RGBE (.hdr) architectural environment maps for PMREM reflections.

Run with Blender's bundled Python:
  "C:\Program Files\Blender Foundation\Blender 5.3\5.3\python\bin\python.exe" design/pbr_textures.py
"""

import os
import struct
import zlib
import math
import numpy as np

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PBR_DIR = os.path.join(ROOT_DIR, "frontend", "textures", "pbr")
HDRI_DIR = os.path.join(ROOT_DIR, "frontend", "textures", "hdri")
os.makedirs(PBR_DIR, exist_ok=True)
os.makedirs(HDRI_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Minimal Pure-Python PNG & KTX2 & Radiance HDR Writers
# ---------------------------------------------------------------------------
def write_png(path, rgba_u8):
    """Write an HxWx4 uint8 numpy array to a valid RGBA PNG."""
    h, w, c = rgba_u8.shape
    assert c == 4
    raw = b"".join(b"\x00" + rgba_u8[y].tobytes() for y in range(h))
    compressed = zlib.compress(raw, level=6)

    def chunk(tag, data):
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    ihdr = struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", ihdr))
        f.write(chunk(b"IDAT", compressed))
        f.write(chunk(b"IEND", b""))


def write_ktx2(path, rgba_u8, is_srgb=True):
    """Write an HxWx4 uint8 array with full mipmap chain into a KTX 2.0 container."""
    h, w, _ = rgba_u8.shape
    vk_format = 43 if is_srgb else 37  # VK_FORMAT_R8G8B8A8_SRGB : UNORM
    transfer = 2 if is_srgb else 1     # KHR_DF_TRANSFER_SRGB : LINEAR

    # Build mip chain down to 1x1
    mips = []
    cur = rgba_u8
    while True:
        mips.append(cur.tobytes())
        cw, ch = cur.shape[1], cur.shape[0]
        if cw == 1 and ch == 1:
            break
        nw = max(1, cw // 2)
        nh = max(1, ch // 2)
        # Box filter downsample on uint16 to avoid overflow
        cur_f = cur.astype(np.float32)
        if cw >= 2 and ch >= 2:
            cur_f = 0.25 * (
                cur_f[0:nh*2:2, 0:nw*2:2]
                + cur_f[0:nh*2:2, 1:nw*2:2]
                + cur_f[1:nh*2:2, 0:nw*2:2]
                + cur_f[1:nh*2:2, 1:nw*2:2]
            )
        elif cw >= 2:
            cur_f = 0.5 * (cur_f[:, 0:nw*2:2] + cur_f[:, 1:nw*2:2])
        else:
            cur_f = 0.5 * (cur_f[0:nh*2:2, :] + cur_f[1:nh*2:2, :])
        cur = np.clip(cur_f + 0.5, 0, 255).astype(np.uint8)

    level_count = len(mips)

    # KTX2 DFD (4 samples * 16 bytes + 28 bytes header = 92 bytes total)
    # descriptorBlockSize field = 24 + 16*4 = 88
    dfd_header = struct.pack(
        "<IHHHHBBBB4B8B",
        92,           # totalSize
        0,            # vendorId
        0,            # descriptorType = BASICFORMAT
        2,            # versionNumber
        88,           # descriptorBlockSize
        2,            # colorModel = KHR_DF_MODEL_RGBSDA
        1,            # colorPrimaries = BT709
        transfer,     # transferFunction
        0,            # flags
        0, 0, 0, 0,   # texelBlockDimension (1x1x1x1 -> stored as dim - 1)
        4, 0, 0, 0, 0, 0, 0, 0  # bytesPlane
    )
    samples = bytearray()
    # Channel types: R=0, G=1, B=2, A=15
    for idx, ch_id in enumerate([0, 1, 2, 15]):
        samples += struct.pack(
            "<HBB4BII",
            idx * 8,     # bitOffset
            7,           # bitLength - 1
            ch_id,       # channelType
            0, 0, 0, 0,  # samplePosition
            0,           # sampleLower
            255          # sampleUpper
        )
    dfd_bytes = dfd_header + bytes(samples)

    # Key-value metadata (4-byte aligned)
    kv_key = b"KTXwriter\x00"
    kv_val = b"LAVISH-PBR-KTX2\x00"
    kv_len = len(kv_key) + len(kv_val)
    kv_pad = (4 - (kv_len % 4)) % 4
    kvd_bytes = struct.pack("<I", kv_len) + kv_key + kv_val + (b"\x00" * kv_pad)

    identifier = bytes([0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A])
    header_size = 12 + 68
    level_index_size = level_count * 24
    dfd_offset = header_size + level_index_size
    kvd_offset = dfd_offset + len(dfd_bytes)

    # Levels are stored smallest mip first in file payload
    cursor = kvd_offset + len(kvd_bytes)
    pad0 = (4 - (cursor % 4)) % 4
    data_chunks = [b"\x00" * pad0]
    cursor += pad0
    offsets = [0] * level_count
    for lvl in range(level_count - 1, -1, -1):
        pad = (4 - (cursor % 4)) % 4
        if pad:
            data_chunks.append(b"\x00" * pad)
            cursor += pad
        offsets[lvl] = cursor
        data_chunks.append(mips[lvl])
        cursor += len(mips[lvl])

    level_index = bytearray()
    for lvl in range(level_count):
        nbytes = len(mips[lvl])
        level_index += struct.pack("<QQQ", offsets[lvl], nbytes, nbytes)

    ktx_header = struct.pack(
        "<13IQQ",
        vk_format,
        1,            # typeSize
        w,            # pixelWidth
        h,            # pixelHeight
        0,            # pixelDepth
        0,            # layerCount
        1,            # faceCount
        level_count,
        0,            # supercompressionScheme = NONE
        dfd_offset,
        len(dfd_bytes),
        kvd_offset,
        len(kvd_bytes),
        0,            # sgdByteOffset
        0             # sgdByteLength
    )

    with open(path, "wb") as f:
        f.write(identifier)
        f.write(ktx_header)
        f.write(level_index)
        f.write(dfd_bytes)
        f.write(kvd_bytes)
        for ch in data_chunks:
            f.write(ch)


def write_hdr(path, rgb_float):
    """Write an HxWx3 float32 linear image to Radiance RGBE (.hdr) format."""
    h, w, _ = rgb_float.shape
    with open(path, "wb") as f:
        f.write(b"#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n")
        f.write(f"-Y {h} +X {w}\n".encode("ascii"))

        # Uncompressed scanlines (fast, universally supported by Three.js RGBELoader)
        max_c = np.max(rgb_float, axis=2)
        rgbe = np.zeros((h, w, 4), dtype=np.uint8)
        mask = max_c > 1e-32
        mantissa, exponent = np.frexp(np.where(mask, max_c, 1.0))
        scale = np.where(mask, (mantissa * 256.0) / np.where(mask, max_c, 1.0), 0.0)
        rgbe[..., 0] = np.clip(rgb_float[..., 0] * scale, 0, 255).astype(np.uint8)
        rgbe[..., 1] = np.clip(rgb_float[..., 1] * scale, 0, 255).astype(np.uint8)
        rgbe[..., 2] = np.clip(rgb_float[..., 2] * scale, 0, 255).astype(np.uint8)
        rgbe[..., 3] = np.where(mask, exponent + 128, 0).astype(np.uint8)
        f.write(rgbe.tobytes())


# ---------------------------------------------------------------------------
# Tileable Procedural Noise Helpers (Deterministic)
# ---------------------------------------------------------------------------
def tileable_fbm(size, octaves=4, seed=42, scale_x=4.0, scale_y=4.0):
    """Generate deterministic tileable multi-octave value noise in [0, 1]."""
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size

    for o in range(octaves):
        gx = max(2, int(round(scale_x * (2 ** o))))
        gy = max(2, int(round(scale_y * (2 ** o))))
        grid = rng.random((gy, gx), dtype=np.float32)

        fx = (xx * gx) % gx
        fy = (yy * gy) % gy
        x0 = np.floor(fx).astype(np.int32)
        y0 = np.floor(fy).astype(np.int32)
        x1 = (x0 + 1) % gx
        y1 = (y0 + 1) % gy

        tx = fx - x0
        ty = fy - y0
        ux = tx * tx * (3.0 - 2.0 * tx)
        uy = ty * ty * (3.0 - 2.0 * ty)

        v00 = grid[y0, x0]
        v10 = grid[y0, x1]
        v01 = grid[y1, x0]
        v11 = grid[y1, x1]

        val = (v00 * (1 - ux) + v10 * ux) * (1 - uy) + (v01 * (1 - ux) + v11 * ux) * uy
        acc += val * amp
        norm += amp
        amp *= 0.5

    return acc / max(norm, 1e-6)


def height_to_normal(height, strength=3.0):
    """Convert tileable heightmap [0,1] into tangent-space RGB normal uint8."""
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * 0.5 * strength
    nx = -dx
    ny = -dy
    nz = np.ones_like(height)
    length = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    nx /= length
    ny /= length
    nz /= length
    rgb = np.stack([(nx * 0.5 + 0.5), (ny * 0.5 + 0.5), (nz * 0.5 + 0.5)], axis=2)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_pbr_set(name, albedo_rgb, height, roughness_f, metallic_f=None, ao_f=None, normal_strength=2.5):
    """Save Albedo, Normal, Roughness, and optional Metallic/AO as PNG + KTX2."""
    h, w, _ = albedo_rgb.shape
    alpha = np.full((h, w, 1), 255, dtype=np.uint8)

    albedo_u8 = np.concatenate([np.clip(albedo_rgb * 255.0, 0, 255).astype(np.uint8), alpha], axis=2)
    normal_rgb = height_to_normal(height, strength=normal_strength)
    normal_u8 = np.concatenate([normal_rgb, alpha], axis=2)

    r_u8_val = np.clip(roughness_f * 255.0, 0, 255).astype(np.uint8)
    rough_u8 = np.stack([r_u8_val, r_u8_val, r_u8_val, np.full((h, w), 255, dtype=np.uint8)], axis=2)

    if ao_f is None:
        ao_f = 0.85 + 0.15 * np.clip(height, 0, 1)
    ao_val = np.clip(ao_f * 255.0, 0, 255).astype(np.uint8)
    ao_u8 = np.stack([ao_val, ao_val, ao_val, np.full((h, w), 255, dtype=np.uint8)], axis=2)

    write_png(os.path.join(PBR_DIR, f"{name}_albedo.png"), albedo_u8)
    write_png(os.path.join(PBR_DIR, f"{name}_normal.png"), normal_u8)
    write_png(os.path.join(PBR_DIR, f"{name}_roughness.png"), rough_u8)
    write_png(os.path.join(PBR_DIR, f"{name}_ao.png"), ao_u8)

    write_ktx2(os.path.join(PBR_DIR, f"{name}_albedo.ktx2"), albedo_u8, is_srgb=True)
    write_ktx2(os.path.join(PBR_DIR, f"{name}_normal.ktx2"), normal_u8, is_srgb=False)
    write_ktx2(os.path.join(PBR_DIR, f"{name}_roughness.ktx2"), rough_u8, is_srgb=False)
    write_ktx2(os.path.join(PBR_DIR, f"{name}_ao.ktx2"), ao_u8, is_srgb=False)

    if metallic_f is not None:
        m_val = np.clip(metallic_f * 255.0, 0, 255).astype(np.uint8)
        met_u8 = np.stack([m_val, m_val, m_val, np.full((h, w), 255, dtype=np.uint8)], axis=2)
        write_png(os.path.join(PBR_DIR, f"{name}_metallic.png"), met_u8)
        write_ktx2(os.path.join(PBR_DIR, f"{name}_metallic.ktx2"), met_u8, is_srgb=False)


# ---------------------------------------------------------------------------
# Material Generators
# ---------------------------------------------------------------------------
def build_brushed_metal(name, base_rgb, rough_base, seed, horizontal=False, metal_val=0.92):
    S = 256
    # Directional anisotropic hairline brushing (vertical for elevator doors/frames when horizontal=False)
    sx, sy = (1.5, 160.0) if horizontal else (160.0, 1.5)
    streaks = tileable_fbm(S, octaves=3, seed=seed, scale_x=sx, scale_y=sy)
    micro = tileable_fbm(S, octaves=2, seed=seed + 101, scale_x=16.0, scale_y=16.0)
    height = 0.84 * streaks + 0.16 * micro
    tone = 0.84 + 0.28 * height
    albedo = np.clip(np.array(base_rgb, dtype=np.float32)[None, None, :] * tone[..., None], 0, 1)
    rough = np.clip(rough_base + (height - 0.5) * 0.12, 0.08, 0.65)
    metal = np.full((S, S), metal_val, dtype=np.float32)
    save_pbr_set(name, albedo, height, rough, metallic_f=metal, normal_strength=0.55)


def build_wood(name, light_rgb, dark_rgb, seed, ring_freq=22.0, rough_base=0.38):
    S = 256
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
    warp = tileable_fbm(S, octaves=4, seed=seed, scale_x=4.0, scale_y=2.0)
    pore = tileable_fbm(S, octaves=3, seed=seed + 55, scale_x=48.0, scale_y=4.0)
    grain_phase = (xx * ring_freq + warp * 0.65) * math.pi * 2.0
    grain = 0.5 + 0.5 * np.sin(grain_phase)
    grain = np.power(grain, 0.78)
    blend = np.clip(0.65 * grain + 0.35 * pore, 0, 1)
    c1 = np.array(dark_rgb, dtype=np.float32)[None, None, :]
    c2 = np.array(light_rgb, dtype=np.float32)[None, None, :]
    albedo = c1 * (1.0 - blend[..., None]) + c2 * blend[..., None]
    rough = np.clip(rough_base + (1.0 - blend) * 0.12, 0.18, 0.75)
    save_pbr_set(name, albedo, blend, rough, normal_strength=0.32)


def build_marble(name, base_rgb, vein_rgb, gold_vein_rgb, seed, rough_base=0.14):
    S = 256
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
    turb = tileable_fbm(S, octaves=5, seed=seed, scale_x=4.0, scale_y=4.0)
    turb2 = tileable_fbm(S, octaves=4, seed=seed + 17, scale_x=8.0, scale_y=8.0)
    vein_dist = np.abs(np.sin((xx * 2.0 + yy * 1.0 + turb * 2.3) * math.pi))
    veins = np.power(np.clip(1.0 - vein_dist * 4.5, 0, 1), 2.4)
    sub_vein = np.power(np.clip(1.0 - np.abs(np.sin((xx * 3.0 - yy * 2.0 + turb2 * 2.8) * math.pi)) * 7.0, 0, 1), 3.0)

    base = np.array(base_rgb, dtype=np.float32)[None, None, :] * (0.94 + 0.1 * turb[..., None])
    vein = np.array(vein_rgb, dtype=np.float32)[None, None, :]
    gvein = np.array(gold_vein_rgb, dtype=np.float32)[None, None, :]

    albedo = base * (1.0 - veins[..., None] * 0.75) + vein * (veins[..., None] * 0.75)
    albedo = albedo * (1.0 - sub_vein[..., None] * 0.55) + gvein * (sub_vein[..., None] * 0.55)
    height = 1.0 - np.clip(veins * 0.45 + sub_vein * 0.25, 0, 1)
    rough = np.clip(rough_base + veins * 0.14 + turb2 * 0.04, 0.06, 0.55)
    save_pbr_set(name, albedo, height, rough, normal_strength=1.1)


def build_granite(name, c1_rgb, c2_rgb, c3_rgb, seed, rough_base=0.28):
    S = 256
    f1 = tileable_fbm(S, octaves=4, seed=seed, scale_x=40.0, scale_y=40.0)
    f2 = tileable_fbm(S, octaves=3, seed=seed + 31, scale_x=80.0, scale_y=80.0)
    c1 = np.array(c1_rgb, dtype=np.float32)[None, None, :]
    c2 = np.array(c2_rgb, dtype=np.float32)[None, None, :]
    c3 = np.array(c3_rgb, dtype=np.float32)[None, None, :]
    w1 = np.clip((f1 - 0.55) * 3.0, 0, 1)[..., None]
    w2 = np.clip((f2 - 0.62) * 3.2, 0, 1)[..., None]
    albedo = c1 * (1 - w1) + c2 * w1
    albedo = albedo * (1 - w2) + c3 * w2
    height = 0.6 * f1 + 0.4 * f2
    rough = np.clip(rough_base + (1.0 - height) * 0.2, 0.15, 0.65)
    save_pbr_set(name, albedo, height, rough, normal_strength=2.0)


def build_travertine(name, seed=70):
    S = 256
    bands = tileable_fbm(S, octaves=4, seed=seed, scale_x=2.0, scale_y=16.0)
    pores = tileable_fbm(S, octaves=3, seed=seed + 11, scale_x=20.0, scale_y=48.0)
    pit = np.where(pores < 0.24, 0.0, 1.0).astype(np.float32)
    base = np.array([0.84, 0.78, 0.68], dtype=np.float32)[None, None, :] * (0.85 + 0.22 * bands[..., None])
    dark = np.array([0.52, 0.46, 0.39], dtype=np.float32)[None, None, :]
    albedo = base * pit[..., None] + dark * (1.0 - pit[..., None])
    height = 0.6 * bands + 0.4 * pit
    rough = np.clip(0.34 + (1.0 - pit) * 0.35 + bands * 0.08, 0.22, 0.85)
    save_pbr_set(name, albedo, height, rough, normal_strength=2.8)


def build_checker_plate(name="checker_plate"):
    S = 256
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
    cells = 8.0
    gx = (xx * cells) % 1.0 - 0.5
    gy = (yy * cells) % 1.0 - 0.5
    parity = (np.floor(xx * cells).astype(np.int32) + np.floor(yy * cells).astype(np.int32)) % 2
    # Rotate 45 deg alternating diamonds
    u = np.where(parity == 0, (gx + gy) * 0.7071, (gx - gy) * 0.7071)
    v = np.where(parity == 0, (-gx + gy) * 0.7071, (gx + gy) * 0.7071)
    diamond = np.clip(1.0 - (np.abs(u) / 0.28 + np.abs(v) / 0.11), 0, 1)
    bump = np.power(diamond, 0.65)
    micro = tileable_fbm(S, octaves=3, seed=91, scale_x=24.0, scale_y=24.0)
    height = np.clip(0.75 * bump + 0.25 * micro, 0, 1)
    base = np.array([0.32, 0.35, 0.38], dtype=np.float32)[None, None, :] * (0.8 + 0.35 * height[..., None])
    rough = np.clip(0.45 - bump * 0.18 + micro * 0.1, 0.2, 0.75)
    metal = np.full((S, S), 0.88, dtype=np.float32)
    save_pbr_set(name, base, height, rough, metallic_f=metal, normal_strength=5.5)


def build_textured_arch(name="textured_architectural"):
    S = 256
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
    flutes = 0.5 + 0.5 * np.cos(xx * 24.0 * math.pi * 2.0)
    grain = tileable_fbm(S, octaves=3, seed=112, scale_x=12.0, scale_y=12.0)
    height = 0.82 * flutes + 0.18 * grain
    base = np.array([0.16, 0.17, 0.19], dtype=np.float32)[None, None, :] * (0.72 + 0.42 * flutes[..., None])
    rough = np.clip(0.36 + (1.0 - flutes) * 0.22, 0.2, 0.7)
    metal = np.full((S, S), 0.62, dtype=np.float32)
    save_pbr_set(name, base, height, rough, metallic_f=metal, normal_strength=4.5)


def build_decorative_pattern(name="decorative_pattern"):
    S = 256
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
    rep = 6.0
    u = np.abs((xx * rep) % 1.0 - 0.5)
    v = np.abs((yy * rep) % 1.0 - 0.5)
    line1 = np.exp(-np.power((u + v - 0.5) * 28.0, 2.0))
    line2 = np.exp(-np.power((np.maximum(u, v) - 0.44) * 32.0, 2.0))
    inlay = np.clip(line1 + line2, 0, 1)
    stone = tileable_fbm(S, octaves=4, seed=131, scale_x=8.0, scale_y=8.0)
    bg = np.array([0.08, 0.09, 0.11], dtype=np.float32)[None, None, :] * (0.85 + 0.25 * stone[..., None])
    gold = np.array([0.84, 0.71, 0.48], dtype=np.float32)[None, None, :]
    albedo = bg * (1.0 - inlay[..., None]) + gold * inlay[..., None]
    height = 0.25 * stone + 0.75 * inlay
    rough = np.clip(0.38 * (1.0 - inlay) + 0.18 * inlay, 0.15, 0.65)
    metal = np.clip(0.12 * (1.0 - inlay) + 0.92 * inlay, 0, 1)
    save_pbr_set(name, albedo, height, rough, metallic_f=metal, normal_strength=3.0)


# ---------------------------------------------------------------------------
# Equirectangular Radiance HDRI Environments (256x128 float32 RGBE)
# ---------------------------------------------------------------------------
def build_hdri(filename, sky_bot, sky_top, lights):
    W, H = 256, 128
    v = np.linspace(0, 1, H, dtype=np.float32)[:, None]  # 0=top (+Y), 1=bottom (-Y)
    u = np.linspace(0, 1, W, dtype=np.float32)[None, :]
    theta = v * math.pi
    phi = u * 2.0 * math.pi

    dx = np.sin(theta) * np.cos(phi)
    dy = np.broadcast_to(np.cos(theta), (H, W))
    dz = np.sin(theta) * np.sin(phi)

    up_blend = np.clip(dy * 0.5 + 0.5, 0, 1)[..., None]
    img = np.array(sky_bot, dtype=np.float32)[None, None, :] * (1.0 - up_blend) + np.array(sky_top, dtype=np.float32)[None, None, :] * up_blend

    for ldir, col, sharpness, intensity in lights:
        lv = np.array(ldir, dtype=np.float32)
        lv /= np.linalg.norm(lv)
        dot = np.clip(dx * lv[0] + dy * lv[1] + dz * lv[2], 0, 1)
        glow = np.power(dot, sharpness) * intensity
        img += glow[..., None] * np.array(col, dtype=np.float32)[None, None, :]

    write_hdr(os.path.join(HDRI_DIR, filename), img)


def main():
    print("Generating LAVISH Contrast-Rich PBR Texture Suite (PNG + KTX2)...")
    build_brushed_metal("brushed_stainless", [0.573, 0.616, 0.659], 0.28, 11, horizontal=False, metal_val=0.90)
    build_brushed_metal("gunmetal_steel", [0.204, 0.239, 0.275], 0.32, 19, horizontal=False, metal_val=0.85)
    build_brushed_metal("champagne_gold", [0.84, 0.70, 0.48], 0.20, 22, horizontal=False, metal_val=0.94)
    build_brushed_metal("rose_gold", [0.82, 0.58, 0.52], 0.21, 33, horizontal=False, metal_val=0.92)
    build_brushed_metal("copper_bronze", [0.722, 0.451, 0.271], 0.24, 44, horizontal=False, metal_val=0.90)
    build_brushed_metal("titanium_black", [0.09, 0.11, 0.14], 0.28, 55, horizontal=False, metal_val=0.86)

    build_wood("walnut_wood", [0.34, 0.18, 0.09], [0.14, 0.06, 0.03], 61, ring_freq=16.0, rough_base=0.38)
    build_wood("oak_wood", [0.66, 0.50, 0.34], [0.42, 0.28, 0.16], 62, ring_freq=20.0, rough_base=0.42)
    build_wood("teak_wood", [0.54, 0.34, 0.16], [0.28, 0.15, 0.06], 63, ring_freq=18.0, rough_base=0.36)
    build_wood("dark_ebony", [0.14, 0.11, 0.09], [0.04, 0.03, 0.03], 64, ring_freq=24.0, rough_base=0.32)

    build_marble("carrara_marble", [0.91, 0.91, 0.90], [0.52, 0.54, 0.56], [0.72, 0.48, 0.30], 71, rough_base=0.14)
    build_marble("grey_marble", [0.46, 0.49, 0.53], [0.18, 0.21, 0.25], [0.72, 0.45, 0.27], 74, rough_base=0.14)
    build_marble("black_marquina", [0.06, 0.07, 0.09], [0.80, 0.82, 0.85], [0.72, 0.45, 0.27], 72, rough_base=0.12)
    build_travertine("travertine_stone", 73)
    build_granite("italian_granite", [0.14, 0.15, 0.17], [0.36, 0.37, 0.39], [0.78, 0.76, 0.74], 81, rough_base=0.22)
    build_granite("grey_granite", [0.42, 0.44, 0.47], [0.24, 0.26, 0.28], [0.74, 0.75, 0.76], 82, rough_base=0.28)

    build_checker_plate("checker_plate")
    build_textured_arch("textured_architectural")
    build_decorative_pattern("decorative_pattern")

    print("Generating Balanced Architectural HDRI Studio Environments...")
    build_hdri(
        "midnight_luxury.hdr",
        sky_bot=[0.09, 0.11, 0.15],
        sky_top=[0.36, 0.42, 0.50],
        lights=[
            ([0.45, 0.80, 0.45], [1.0, 0.96, 0.92], 24.0, 7.5),
            ([-0.65, 0.50, 0.35], [0.82, 0.90, 1.0], 18.0, 4.5),
            ([0.0, 0.30, -0.9], [0.72, 0.86, 1.0], 22.0, 3.8),
            ([0.85, 0.25, 0.15], [1.0, 0.94, 0.86], 28.0, 5.0),
        ],
    )
    build_hdri(
        "daylight_arch.hdr",
        sky_bot=[0.11, 0.14, 0.18],
        sky_top=[0.48, 0.55, 0.64],
        lights=[
            ([-0.55, 0.82, 0.48], [1.0, 0.99, 0.96], 26.0, 8.2),
            ([0.75, 0.42, 0.35], [0.80, 0.90, 0.98], 20.0, 4.2),
            ([0.0, 0.95, -0.25], [0.95, 0.98, 1.0], 18.0, 4.6),
            ([0.25, 0.25, 0.90], [0.90, 0.95, 1.0], 32.0, 3.6),
        ],
    )
    build_hdri(
        "warm_lobby.hdr",
        sky_bot=[0.12, 0.13, 0.16],
        sky_top=[0.44, 0.48, 0.54],
        lights=[
            ([0.0, 0.92, 0.15], [1.0, 0.93, 0.82], 24.0, 7.6),
            ([0.65, 0.40, 0.55], [0.90, 0.95, 1.0], 20.0, 4.4),
            ([-0.65, 0.40, 0.55], [0.78, 0.90, 1.0], 20.0, 3.8),
        ],
    )
    build_hdri(
        "industrial_studio.hdr",
        sky_bot=[0.10, 0.12, 0.16],
        sky_top=[0.40, 0.46, 0.54],
        lights=[
            ([0.7, 0.72, 0.3], [1.0, 0.98, 0.96], 28.0, 7.5),
            ([-0.8, 0.45, 0.3], [0.80, 0.90, 1.0], 20.0, 4.5),
            ([0.0, 0.95, -0.3], [0.95, 0.98, 1.0], 22.0, 4.8),
        ],
    )
    print(f"Done! PBR maps in {PBR_DIR}, HDRIs in {HDRI_DIR}")


if __name__ == "__main__":
    main()
