import os
import math
import numpy as np
from PIL import Image, ImageFilter

ASSETS_DIR = r"c:/Users/rex12/Documents/shoes/public/assets"
SHOES_DIR = os.path.join(ASSETS_DIR, "shoes")

SRC_BROWN = r"C:/Users/rex12/.gemini/antigravity/brain/5d93babf-234b-414b-841e-a59e070e796f/.user_uploaded/media_1796805994725_456cb5b0.png"
SRC_BLACK = r"C:/Users/rex12/.gemini/antigravity/brain/5d93babf-234b-414b-841e-a59e070e796f/.user_uploaded/media_1796828653395_47b8e427.png"
SRC_CHELSEA = r"C:/Users/rex12/.gemini/antigravity/brain/5d93babf-234b-414b-841e-a59e070e796f/.user_uploaded/media_1796827002517_68314fcd.png"


def gaussian_blur_np(arr: np.ndarray, radius: float) -> np.ndarray:
    if radius <= 0.1:
        return arr.copy()
    im = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="L")
    im = im.filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(im, dtype=np.float32) / 255.0


def compute_edt_approx(binary_mask: np.ndarray) -> np.ndarray:
    h, w = binary_mask.shape
    dist = np.where(binary_mask, 1e6, 0.0).astype(np.float32)
    for y in range(h):
        row = dist[y]
        if y > 0:
            prev = dist[y - 1]
            np.minimum(row, prev + 1.0, out=row)
            np.minimum(row[1:], prev[:-1] + 1.4142, out=row[1:])
            np.minimum(row[:-1], prev[1:] + 1.4142, out=row[:-1])
        for x in range(1, w):
            if row[x] > row[x - 1] + 1.0:
                row[x] = row[x - 1] + 1.0
    for y in range(h - 1, -1, -1):
        row = dist[y]
        if y < h - 1:
            nxt = dist[y + 1]
            np.minimum(row, nxt + 1.0, out=row)
            np.minimum(row[:-1], nxt[1:] + 1.4142, out=row[:-1])
            np.minimum(row[1:], nxt[:-1] + 1.4142, out=row[1:])
        for x in range(w - 2, -1, -1):
            if row[x] > row[x + 1] + 1.0:
                row[x] = row[x + 1] + 1.0
    return dist


def dilate_edges(img_rgb: np.ndarray, a: np.ndarray) -> np.ndarray:
    h, w = a.shape
    out = img_rgb.copy()
    valid = a > 0.15
    for _ in range(6):
        inv = ~valid
        if not np.any(inv):
            break
        acc = np.zeros_like(out)
        cnt = np.zeros((h, w), dtype=np.float32)
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            sy0, sy1 = max(0, -dy), h - max(0, dy)
            sx0, sx1 = max(0, -dx), w - max(0, dx)
            ty0, ty1 = max(0, dy), h - max(0, -dy)
            tx0, tx1 = max(0, dx), w - max(0, -dx)
            v = valid[sy0:sy1, sx0:sx1]
            acc[ty0:ty1, tx0:tx1] += out[sy0:sy1, sx0:sx1] * v[:, :, None]
            cnt[ty0:ty1, tx0:tx1] += v
        fill = inv & (cnt > 0)
        out[fill] = acc[fill] / cnt[fill, None]
        valid = valid | fill
    return out


def save_rgba(path, col, a):
    arr = np.concatenate([np.clip(col * 255.0, 0, 255), np.clip(a[:, :, None] * 255.0, 0, 255)], axis=2).astype(np.uint8)
    Image.fromarray(arr, mode="RGBA").save(path, optimize=True)


def save_thumb(out_dir, col, a):
    arr = np.concatenate([np.clip(col * 255.0, 0, 255), np.clip(a[:, :, None] * 255.0, 0, 255)], axis=2).astype(np.uint8)
    im = Image.fromarray(arr, mode="RGBA")
    im.thumbnail((220, 440), Image.Resampling.LANCZOS)
    im.save(os.path.join(out_dir, "thumb.png"), optimize=True)


def generate_shoe_pack(shoe_id: str, src_path: str, cfg: dict):
    out_dir = os.path.join(SHOES_DIR, shoe_id)
    os.makedirs(out_dir, exist_ok=True)

    raw = Image.open(src_path).convert("RGBA")
    raw_arr = np.asarray(raw, dtype=np.float32) / 255.0
    ys, xs = np.where(raw_arr[:, :, 3] > 0.15)
    cx_src = int((xs.min() + xs.max()) // 2)
    crop_x0 = max(0, min(raw.width - 512, cx_src - 256))
    shoe = raw.crop((crop_x0, 0, crop_x0 + 512, 1024))
    w, h = shoe.size

    rgba = np.asarray(shoe, dtype=np.float32) / 255.0
    rgb = rgba[:, :, :3]
    alpha = rgba[:, :, 3]

    shoe_solid = alpha > 0.35
    dist_edge = compute_edt_approx(shoe_solid)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    maxc = np.max(rgb, axis=2)
    minc = np.min(rgb, axis=2)
    sat = np.where(maxc > 1e-4, (maxc - minc) / (maxc + 1e-4), 0.0)

    # Sole rim
    sole_rim = ((dist_edge < cfg["sole_px"]) & (lum < 0.24)) | (dist_edge < 9.0)
    sole_rim_f = gaussian_blur_np(sole_rim.astype(np.float32), 2.5)

    # Interior cavity
    cx_int, cy_int = 256.0, cfg["cy_int"]
    rx_int, ry_int = cfg["rx_int"], cfg["ry_int"]
    t_heel = np.clip((yy - cfg["tongue_y"]) / 320.0, 0.0, 1.0)
    rx_local = rx_int * (1.02 - 0.30 * t_heel)
    ell_int = ((xx - cx_int) / rx_local) ** 2 + ((yy - cy_int) / ry_int) ** 2
    tongue_cut = np.clip((yy - cfg["tongue_y"]) / 16.0, 0.0, 1.0)
    interior_raw = (ell_int < 0.94) & (yy > cfg["tongue_y"] - 4.0) & (lum < cfg["int_lum_max"])
    interior_mask = gaussian_blur_np(interior_raw.astype(np.float32), 8.0) * tongue_cut
    interior_mask = np.clip(interior_mask * 1.4, 0.0, 1.0) * (alpha > 0.1)

    # Exterior leather mask
    leather_mask = shoe_solid.astype(np.float32) * (1.0 - interior_mask * 0.97) * (1.0 - sole_rim_f * 0.85)

    # Optional matte elastic side gore exclusion (for Chelsea boot)
    if cfg.get("has_elastic_gore"):
        gore_y = np.exp(-((yy - 680.0) / 130.0) ** 2)
        gore_side = np.clip(1.0 - np.abs(dist_edge - 24.0) / 28.0, 0.0, 1.0) * (yy > 530.0) * (yy < 835.0)
        gore_mask = np.clip(gore_y * gore_side * 1.2, 0.0, 0.72)
        leather_mask = leather_mask * (1.0 - gore_mask)

    leather_mask = np.clip(gaussian_blur_np(leather_mask, 2.0), 0.0, 1.0) * np.clip(alpha * 2.0, 0.0, 1.0)

    # Highlight & crevice masks
    toe_zone = np.exp(-(((xx - 256.0) / 135.0) ** 2 + ((yy - 255.0) / 215.0) ** 2))
    vamp_zone = np.exp(-(((xx - 256.0) / 140.0) ** 2 + ((yy - 475.0) / 130.0) ** 2)) * 0.75
    toe_vamp_mask = np.clip((toe_zone + vamp_zone) * leather_mask, 0.0, 1.0)

    lum_smooth = gaussian_blur_np(lum, 6.0)
    crevice = np.clip((lum_smooth - lum) * 4.5, 0.0, 1.0) * leather_mask

    # --- 2.5D Sculpted Height Map ---
    d_norm = np.clip(dist_edge / 112.0, 0.0, 1.0)
    dome = np.power(np.sin(d_norm * (math.pi * 0.5)), 0.72)
    toe_ramp = np.clip((yy - 52.0) / 250.0, 0.0, 1.0)
    instep_boost = 0.55 + 0.45 * np.power(toe_ramp, 0.65)
    instep_band = np.exp(-((yy - cfg["instep_y"]) / 68.0) ** 2) * np.clip(dist_edge / 40.0, 0.0, 1.0)
    heel_rim = np.exp(-((yy - 920.0) / 55.0) ** 2) * (1.0 - interior_mask)

    macro_h = dome * instep_boost * 0.76 + instep_band * 0.16 + heel_rim * 0.08
    interior_bowl = np.power(np.clip(1.0 - ell_int, 0.0, 1.0), 0.65) * interior_mask
    macro_h = macro_h * (1.0 - interior_bowl * 0.88)
    macro_h = macro_h * (1.0 - sole_rim_f * 0.48) + sole_rim_f * 0.10
    macro_h = gaussian_blur_np(np.clip(macro_h, 0.0, 1.0), 7.5)

    detail_med = (lum - gaussian_blur_np(lum, 10.0)) * leather_mask
    detail_fine = (lum - gaussian_blur_np(lum, 2.2)) * leather_mask
    height_map = np.clip(macro_h * 0.88 + 0.04 + detail_med * 0.06 + detail_fine * 0.025, 0.0, 1.0)
    height_map = np.where(alpha > 0.05, height_map, 0.0)

    # --- Tangent-Space Normal Map ---
    h_for_norm = macro_h * 0.75 + np.clip(lum, 0.0, 1.0) * 0.14 * leather_mask + detail_fine * 0.12
    h_for_norm = np.where(alpha > 0.05, h_for_norm, 0.0)

    gx = np.zeros_like(h_for_norm)
    gy = np.zeros_like(h_for_norm)
    gx[:, 1:-1] = (h_for_norm[:, 2:] - h_for_norm[:, :-2]) * 0.5
    gy[1:-1, :] = (h_for_norm[2:, :] - h_for_norm[:-2, :]) * 0.5

    fine_gx = np.zeros_like(lum)
    fine_gy = np.zeros_like(lum)
    fine_gx[:, 1:-1] = (lum[:, 2:] - lum[:, :-2]) * 0.5 * leather_mask[:, 1:-1]
    fine_gy[1:-1, :] = (lum[2:, :] - lum[:-2, :]) * 0.5 * leather_mask[1:-1, :]

    nx = -(gx * 17.5 + fine_gx * 2.4)
    ny = (gy * 17.5 + fine_gy * 2.4)
    nz = np.ones_like(nx)
    nlen = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    normal_rgb = np.stack([nx / nlen * 0.5 + 0.5, ny / nlen * 0.5 + 0.5, nz / nlen * 0.5 + 0.5], axis=2)
    normal_rgb = np.where(alpha[:, :, None] > 0.05, normal_rgb, np.array([0.5, 0.5, 1.0], dtype=np.float32))

    # --- Per-shoe Dirty / Clean / Polished Albedo Synthesis ---
    blur_rgb = np.stack([gaussian_blur_np(rgb[:, :, c], 12.0) for c in range(3)], axis=2)
    high_freq = rgb - blur_rgb

    if shoe_id == "black":
        # New black dress loafer photo is ALREADY gleaming mirror-gloss obsidian black!
        # Keep this exact gorgeous glossy photo as the "Polished" target, and synthesize
        # a pixel-aligned dull/dusty/scuffed "Before" version + clean matte intermediate state!
        rng = np.random.default_rng(108)
        noise_coarse = gaussian_blur_np(rng.random((h, w)).astype(np.float32), 20.0)
        noise_med = gaussian_blur_np(rng.random((h, w)).astype(np.float32), 6.0)
        noise_fine = gaussian_blur_np(rng.random((h, w)).astype(np.float32), 1.8)

        # Suppress harsh bright specular reflections for the dull matte Before & Clean states
        spec_mask = np.clip((lum - 0.16) * 2.2, 0.0, 1.0) * leather_mask
        spec_mask = gaussian_blur_np(spec_mask, 4.5) * leather_mask
        matte_charcoal = np.array([0.075, 0.080, 0.090], dtype=np.float32)
        base_matte = rgb * (1.0 - spec_mask[:, :, None] * 0.72) + matte_charcoal * (spec_mask[:, :, None] * 0.72)

        # Dirty Before: muted dusty charcoal-black + realistic chalky scuffs & dry wax haze on toe & vamp folds
        toe_scuff = np.exp(-(((xx - 256.0) / 115.0) ** 2 + ((yy - 170.0) / 115.0) ** 2)) * np.clip((noise_med - 0.36) * 3.0, 0.0, 1.0)
        vamp_scuff = np.exp(-(((xx - 256.0) / 120.0) ** 2 + ((yy - 370.0) / 145.0) ** 2)) * np.clip((noise_coarse * 0.55 + noise_fine * 0.45 - 0.40) * 3.0, 0.0, 1.0)
        scuff_amt = np.clip((toe_scuff * 0.85 + vamp_scuff * 0.78) * leather_mask, 0.0, 0.85)

        dusty_base = np.clip(base_matte * 0.75 + np.array([0.11, 0.11, 0.115], dtype=np.float32), 0.0, 1.0)
        scuff_col = np.array([0.48, 0.49, 0.51], dtype=np.float32)
        dirty_l = np.clip(dusty_base * (1.0 - scuff_amt[:, :, None] * 0.62) + scuff_col * (scuff_amt[:, :, None] * 0.62), 0.0, 1.0)
        dirty_rgb = rgb * (1.0 - leather_mask[:, :, None]) + dirty_l * leather_mask[:, :, None]

        # Clean Matte: even dark charcoal leather (dust & scuffs washed away, awaiting black cream & mirror buff!)
        clean_l = np.clip(base_matte * 0.92 + high_freq * 0.22, 0.02, 0.42)
        clean_rgb = rgb * (1.0 - leather_mask[:, :, None]) + clean_l * leather_mask[:, :, None]

        # Polished Obsidian: preserve the user's exact ultra-glossy mirror-black dress shoe photo!
        pol_rgb = rgb.copy()

    elif shoe_id == "chelsea":
        # Original Chelsea boot photo is ALREADY glossy clean chestnut!
        # Synthesize realistic dry, dusty, scuffed "Before" version directly on leather_mask,
        # and keep the lush chestnut glow (enhanced!) for "After / Polished"!
        rng = np.random.default_rng(77)
        noise_coarse = gaussian_blur_np(rng.random((h, w)).astype(np.float32), 22.0)
        noise_med = gaussian_blur_np(rng.random((h, w)).astype(np.float32), 6.5)
        noise_fine = gaussian_blur_np(rng.random((h, w)).astype(np.float32), 2.0)

        # Suppress baked-in bright specular highlight on original photo for dirty/clean matte states
        spec_mask = np.clip((lum - 0.36) * 2.2, 0.0, 1.0) * leather_mask
        spec_mask = gaussian_blur_np(spec_mask, 10.0) * leather_mask
        base_matte = rgb * (1.0 - spec_mask[:, :, None] * 0.42) + np.array([0.46, 0.20, 0.10], dtype=np.float32) * (spec_mask[:, :, None] * 0.42)

        # Dirty Before: desaturated dry dusty brown + chalky scuffs on toe & vamp creases!
        toe_scuff = np.exp(-(((xx - 252.0) / 115.0) ** 2 + ((yy - 165.0) / 110.0) ** 2)) * np.clip((noise_med - 0.36) * 3.2, 0.0, 1.0)
        vamp_scuff = np.exp(-(((xx - 260.0) / 120.0) ** 2 + ((yy - 360.0) / 135.0) ** 2)) * np.clip((noise_coarse * 0.6 + noise_fine * 0.4 - 0.42) * 3.0, 0.0, 1.0)
        scuff_amt = np.clip((toe_scuff * 0.85 + vamp_scuff * 0.72) * leather_mask, 0.0, 0.85)

        # Faded dry weathered chestnut tone
        dry_gray = (base_matte[:, :, 0] * 0.35 + base_matte[:, :, 1] * 0.45 + base_matte[:, :, 2] * 0.20)[:, :, None]
        faded = base_matte * 0.62 + dry_gray * 0.38 + np.array([0.11, 0.09, 0.07], dtype=np.float32)
        scuff_col = np.array([0.74, 0.63, 0.53], dtype=np.float32)
        dirty_l = np.clip(faded * (1.0 - scuff_amt[:, :, None] * 0.58) + scuff_col * (scuff_amt[:, :, None] * 0.58), 0.0, 1.0)
        dirty_rgb = rgb * (1.0 - leather_mask[:, :, None]) + dirty_l * leather_mask[:, :, None]

        # Clean Matte: clean even chestnut matte (no dust/scuffs, muted shine before cream)
        clean_l = np.clip(base_matte * 0.94 + high_freq * 0.35, 0.0, 1.0)
        clean_rgb = rgb * (1.0 - leather_mask[:, :, None]) + clean_l * leather_mask[:, :, None]

        # Polished Chestnut: deep, saturated glowing mahogany-chestnut with warm burnished toe!
        burnish_toe = np.exp(-(((xx - 256.0) / 115.0) ** 2 + ((yy - 95.0) / 85.0) ** 2)) * 0.20
        pol_l = np.stack([
            np.power(np.clip(rgb[:, :, 0] * 1.02, 0, 1), 1.05),
            np.power(np.clip(rgb[:, :, 1] * 0.90, 0, 1), 1.18),
            np.power(np.clip(rgb[:, :, 2] * 0.78, 0, 1), 1.32),
        ], axis=2) * (1.0 - burnish_toe[:, :, None])
        pol_rgb = rgb * (1.0 - leather_mask[:, :, None]) + np.clip(pol_l, 0.0, 1.0) * leather_mask[:, :, None]

    # Dilate edges to prevent mipmap halo
    dirty_rgb = dilate_edges(dirty_rgb, alpha)
    clean_rgb = dilate_edges(clean_rgb, alpha)
    pol_rgb = dilate_edges(pol_rgb, alpha)

    save_rgba(os.path.join(out_dir, "shoe_albedo_dirty.png"), dirty_rgb, alpha)
    save_rgba(os.path.join(out_dir, "shoe_albedo_clean.png"), clean_rgb, alpha)
    save_rgba(os.path.join(out_dir, "shoe_albedo_polished.png"), pol_rgb, alpha)

    Image.fromarray(np.clip(height_map * 255.0, 0, 255).astype(np.uint8), mode="L").save(
        os.path.join(out_dir, "shoe_height.png"), optimize=True
    )
    Image.fromarray(np.clip(normal_rgb * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(
        os.path.join(out_dir, "shoe_normal.png"), optimize=True
    )
    zone_mask = np.stack([leather_mask, toe_vamp_mask, crevice, alpha], axis=2)
    Image.fromarray(np.clip(zone_mask * 255.0, 0, 255).astype(np.uint8), mode="RGBA").save(
        os.path.join(out_dir, "shoe_mask.png"), optimize=True
    )
    save_thumb(out_dir, dirty_rgb, alpha)

    # Preview side-by-side in scratch for quick inspection
    preview = Image.new("RGB", (512 * 3, 1024), (24, 20, 18))
    bg = Image.new("RGB", (512, 1024), (34, 26, 22))
    a_im = Image.fromarray((alpha * 255).astype(np.uint8))
    preview.paste(Image.composite(Image.fromarray((dirty_rgb * 255).astype(np.uint8)), bg, a_im), (0, 0))
    preview.paste(Image.composite(Image.fromarray((pol_rgb * 255).astype(np.uint8)), bg, a_im), (512, 0))
    preview.paste(Image.fromarray((height_map * 255).astype(np.uint8)).convert("RGB"), (1024, 0))
    preview.thumbnail((960, 640))
    preview.save(os.path.join(SHOES_DIR, f"_preview_{shoe_id}.png"))
    print(f"[{shoe_id}] Generated complete PBR pack! leather_mask mean={float(leather_mask.mean()):.3f}")


def main():
    # Copy/create thumbnail for original brown loafer inside shoes/brown too
    brown_dir = os.path.join(SHOES_DIR, "brown")
    os.makedirs(brown_dir, exist_ok=True)
    for fname in [
        "shoe_albedo_dirty.png",
        "shoe_albedo_clean.png",
        "shoe_albedo_polished.png",
        "shoe_height.png",
        "shoe_normal.png",
        "shoe_mask.png",
    ]:
        src = os.path.join(ASSETS_DIR, fname)
        dst = os.path.join(brown_dir, fname)
        if os.path.exists(src):
            Image.open(src).save(dst)

    brown_dirty = Image.open(os.path.join(brown_dir, "shoe_albedo_dirty.png")).convert("RGBA")
    brown_dirty.thumbnail((220, 440), Image.Resampling.LANCZOS)
    brown_dirty.save(os.path.join(brown_dir, "thumb.png"), optimize=True)
    print("[brown] Packaged existing brown loafer pack + thumb!")

    generate_shoe_pack("black", SRC_BLACK, {
        "sole_px": 20.0,
        "cy_int": 776.0,
        "rx_int": 92.0,
        "ry_int": 152.0,
        "tongue_y": 612.0,
        "int_lum_max": 0.35,
        "instep_y": 515.0,
        "has_elastic_gore": False,
    })

    generate_shoe_pack("chelsea", SRC_CHELSEA, {
        "sole_px": 22.0,
        "cy_int": 775.0,
        "rx_int": 92.0,
        "ry_int": 152.0,
        "tongue_y": 612.0,
        "int_lum_max": 0.42,
        "instep_y": 500.0,
        "has_elastic_gore": True,
    })


if __name__ == "__main__":
    main()
