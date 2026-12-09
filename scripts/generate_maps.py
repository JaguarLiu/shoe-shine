import os
import math
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance, ImageOps

SRC_PATH = r"C:/Users/rex12/.gemini/antigravity/brain/5d93babf-234b-414b-841e-a59e070e796f/.user_uploaded/media_1796805994725_456cb5b0.png"
OUT_DIR = r"c:/Users/rex12/Documents/shoes/public/assets"
os.makedirs(OUT_DIR, exist_ok=True)


def gaussian_blur_np(arr: np.ndarray, radius: float) -> np.ndarray:
    """Fast Gaussian blur on float32 [0,1] 2D array using PIL."""
    if radius <= 0.1:
        return arr.copy()
    im = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8), mode="L")
    im = im.filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(im, dtype=np.float32) / 255.0


def compute_edt_approx(binary_mask: np.ndarray) -> np.ndarray:
    """
    Fast two-pass Chamfer / Euclidean-like distance transform inside binary_mask (bool).
    Returns float32 pixel distance to nearest False pixel.
    """
    h, w = binary_mask.shape
    inf = 1e6
    dist = np.where(binary_mask, inf, 0.0).astype(np.float32)
    # Forward pass
    for y in range(h):
        row = dist[y]
        if y > 0:
            prev = dist[y - 1]
            # up
            np.minimum(row, prev + 1.0, out=row)
            # up-left
            np.minimum(row[1:], prev[:-1] + 1.4142, out=row[1:])
            # up-right
            np.minimum(row[:-1], prev[1:] + 1.4142, out=row[:-1])
        # left-to-right within row
        for x in range(1, w):
            if row[x] > row[x - 1] + 1.0:
                row[x] = row[x - 1] + 1.0
    # Backward pass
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


def main():
    raw = Image.open(SRC_PATH).convert("RGBA")
    # Center crop horizontally to 512x1024 (original shoe x=[210..554], center=382)
    crop_x0 = 382 - 256  # 126
    crop_x1 = 382 + 256  # 638
    shoe = raw.crop((crop_x0, 0, crop_x1, 1024))
    w, h = shoe.size  # 512, 1024

    rgba = np.asarray(shoe, dtype=np.float32) / 255.0
    rgb = rgba[:, :, :3]
    alpha = rgba[:, :, 3]

    # Clean alpha edge slightly (keep smooth anti-aliasing)
    shoe_solid = alpha > 0.35
    dist_edge = compute_edt_approx(shoe_solid)

    # Coordinate grids normalized
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)

    # Luminance & HSV-like warmth
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    maxc = np.max(rgb, axis=2)
    minc = np.min(rgb, axis=2)
    sat = np.where(maxc > 1e-4, (maxc - minc) / (maxc + 1e-4), 0.0)
    warmth = rgb[:, :, 0] - rgb[:, :, 2]  # brown leather is warm (R >> B)

    # --- 1. Detect anatomical zones ---
    # A) Outer dark rubber/leather sole welt rim: near outer edge & dark/low-warmth
    near_edge = np.clip(1.0 - dist_edge / 26.0, 0.0, 1.0)
    sole_rim = ((dist_edge < 24.0) & (lum < 0.26)) | (dist_edge < 10.0)
    sole_rim_f = gaussian_blur_np(sole_rim.astype(np.float32), 2.5)

    # B) Interior shoe cavity (opening where foot goes in)
    # Located roughly y in [575..915], inside the collar rim (dist_edge > 28)
    # Dark shadowed region inside the collar ellipse
    cx_int, cy_int = 256.0, 742.0
    rx_int, ry_int = 98.0, 168.0
    # Slightly narrower toward heel (bottom), wider toward tongue (top)
    t_heel = np.clip((yy - 575.0) / 340.0, 0.0, 1.0)
    rx_local = rx_int * (1.02 - 0.32 * t_heel)
    ell_int = ((xx - cx_int) / rx_local) ** 2 + ((yy - cy_int) / ry_int) ** 2
    # Interior is inside ellipse AND below tongue cut (y > 578) AND dark shadowed
    # Tongue edge curves gently around y ~ 576
    tongue_cut = np.clip((yy - 576.0) / 14.0, 0.0, 1.0)
    interior_raw = (ell_int < 0.92) & (yy > 574.0) & (lum < 0.42)
    # Refine with smooth blur
    interior_mask = gaussian_blur_np(interior_raw.astype(np.float32), 8.0) * tongue_cut
    interior_mask = np.clip(interior_mask * 1.35, 0.0, 1.0) * (alpha > 0.1)

    # C) Exterior polishable leather mask (1 on brown leather upper, 0 on interior & black sole edge)
    leather_mask = shoe_solid.astype(np.float32) * (1.0 - interior_mask * 0.96) * (1.0 - sole_rim_f * 0.85)
    # Keep collar rim polishable slightly, full strength on toe/vamp/strap
    leather_mask = np.clip(gaussian_blur_np(leather_mask, 2.0), 0.0, 1.0) * np.clip(alpha * 2.0, 0.0, 1.0)

    # D) Toe box & vamp highlight zone (prime mirror-shine zone)
    toe_zone = np.exp(-(((xx - 256.0) / 135.0) ** 2 + ((yy - 255.0) / 210.0) ** 2))
    vamp_zone = np.exp(-(((xx - 256.0) / 140.0) ** 2 + ((yy - 470.0) / 120.0) ** 2)) * 0.7
    toe_vamp_mask = np.clip((toe_zone + vamp_zone) * leather_mask, 0.0, 1.0)

    # E) Stitch / crevice mask (dark fine lines within leather upper: moc-toe seam & penny slot)
    lum_smooth = gaussian_blur_np(lum, 6.0)
    crevice = np.clip((lum_smooth - lum) * 4.5, 0.0, 1.0) * leather_mask
    crevice = np.clip(crevice, 0.0, 1.0)

    # --- 2. Build 2.5D Sculpted Height Map ---
    # Base macro dome from distance-to-edge
    max_d = max(float(dist_edge.max()), 1.0)
    d_norm = np.clip(dist_edge / 115.0, 0.0, 1.0)
    # Plump dome curve: steep rise from sole welt, smooth rounded top
    dome = np.power(np.sin(d_norm * (math.pi * 0.5)), 0.72)

    # Longitudinal arch profile of a loafer (side profile):
    # - Toe (y=60..220): rises smoothly from sole to rounded toe box
    # - Vamp & instep (y=220..565): highest plump area around penny strap & tongue!
    # - Collar walls (y=580..950): raised rim around hollow opening
    long_profile = np.ones_like(yy)
    # Toe slope up
    toe_ramp = np.clip((yy - 50.0) / 240.0, 0.0, 1.0)
    instep_boost = 0.55 + 0.45 * np.power(toe_ramp, 0.65)
    # Extra fullness at penny strap / tongue (y=410..570)
    strap_band = np.exp(-((yy - 475.0) / 62.0) ** 2) * np.clip(dist_edge / 40.0, 0.0, 1.0)
    # Heel counter rim around y=880..965
    heel_rim = np.exp(-((yy - 920.0) / 55.0) ** 2) * (1.0 - interior_mask)

    macro_h = dome * instep_boost * 0.76 + strap_band * 0.16 + heel_rim * 0.08

    # Carve concave interior opening deeply!
    # Smooth deep bowl inside the opening
    interior_bowl = np.clip(1.0 - ell_int, 0.0, 1.0)
    interior_bowl = np.power(interior_bowl, 0.65) * interior_mask
    macro_h = macro_h * (1.0 - interior_bowl * 0.88)

    # Slight ledge drop for sole welt around the perimeter
    macro_h = macro_h * (1.0 - sole_rim_f * 0.48) + sole_rim_f * 0.10

    # Smooth macro height so 3D mesh displacement has zero jagged noise
    macro_h = gaussian_blur_np(np.clip(macro_h, 0.0, 1.0), 7.5)

    # Subtle medium-detail relief (moc-toe apron seam ridge & penny strap edge)
    # Raised apron edge & strap lip
    detail_med = (lum - gaussian_blur_np(lum, 10.0)) * leather_mask
    detail_fine = (lum - gaussian_blur_np(lum, 2.2)) * leather_mask

    height_map = np.clip(macro_h * 0.88 + 0.04 + detail_med * 0.08 + detail_fine * 0.03, 0.0, 1.0)
    height_map = np.where(alpha > 0.05, height_map, 0.0)

    # --- 3. Compute Crisp Tangent-Space Normal Map ---
    # Combine macro 3D curvature + crisp leather pore & stitching micro-normals
    h_for_norm = macro_h * 0.75 + np.clip(lum, 0.0, 1.0) * 0.16 * leather_mask + detail_fine * 0.14
    h_for_norm = np.where(alpha > 0.05, h_for_norm, 0.0)

    # Sobel derivatives
    gx = np.zeros_like(h_for_norm)
    gy = np.zeros_like(h_for_norm)
    gx[:, 1:-1] = (h_for_norm[:, 2:] - h_for_norm[:, :-2]) * 0.5
    gy[1:-1, :] = (h_for_norm[2:, :] - h_for_norm[:-2, :]) * 0.5

    # Boost leather micro-grain normals cleanly
    fine_gx = np.zeros_like(lum)
    fine_gy = np.zeros_like(lum)
    fine_gx[:, 1:-1] = (lum[:, 2:] - lum[:, :-2]) * 0.5 * leather_mask[:, 1:-1]
    fine_gy[1:-1, :] = (lum[2:, :] - lum[:-2, :]) * 0.5 * leather_mask[1:-1, :]

    strength_macro = 18.0
    strength_micro = 2.6
    nx = -(gx * strength_macro + fine_gx * strength_micro)
    ny = (gy * strength_macro + fine_gy * strength_micro)  # OpenGL +Y up tangent space
    nz = np.ones_like(nx)
    nlen = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= nlen
    ny /= nlen
    nz /= nlen

    normal_rgb = np.stack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, nz * 0.5 + 0.5], axis=2)
    # Neutral normal outside alpha
    normal_rgb = np.where(alpha[:, :, None] > 0.05, normal_rgb, np.array([0.5, 0.5, 1.0], dtype=np.float32))

    # --- 4. Generate 3 Pixel-Aligned Albedo States (Dirty / Clean Matte / Restored Cognac) ---
    # Extract high-frequency grain texture so we NEVER lose authentic leather pores & stitching
    blur_r = np.stack([gaussian_blur_np(rgb[:, :, c], 12.0) for c in range(3)], axis=2)
    high_freq = rgb - blur_r  # preserves pores, wrinkles, stitching

    # A) Dirty / Scuffed original (slightly extra dry chalkiness on toe & sides for clear Step 1 feedback)
    # Keep original colors authentic, just clean RGB bleeding into transparent edges
    dirty_rgb = rgb.copy()

    # B) Clean Matte (after foam scrub + scrape + dry):
    # Heal pale chalky scuff marks (pixels that are unusually pale/desaturated compared to healthy brown leather)
    # Healthy mid-brown target around (0.52, 0.31, 0.18)
    healthy_brown = np.array([0.52, 0.30, 0.17], dtype=np.float32)
    # Scuff indicator: high luminance + low saturation on exterior leather
    scuff_score = np.clip((lum - 0.44) * 2.6, 0.0, 1.0) * np.clip((0.52 - sat) * 3.0, 0.0, 1.0) * leather_mask
    scuff_score = gaussian_blur_np(scuff_score, 3.0) * leather_mask

    clean_base = blur_r * (1.0 - scuff_score[:, :, None] * 0.65) + healthy_brown * (scuff_score[:, :, None] * 0.65)
    clean_rgb = np.clip(clean_base + high_freq * 0.92, 0.0, 1.0)
    # Slight warmth & cleanliness lift on leather only
    clean_rgb_warm = np.stack([
        np.power(np.clip(clean_rgb[:, :, 0], 0, 1), 1.02) * 0.98,
        np.power(np.clip(clean_rgb[:, :, 1], 0, 1), 1.08) * 0.94,
        np.power(np.clip(clean_rgb[:, :, 2], 0, 1), 1.15) * 0.88,
    ], axis=2)
    clean_rgb = rgb * (1.0 - leather_mask[:, :, None]) + clean_rgb_warm * leather_mask[:, :, None]

    # C) Polished Restored Cognac (matching video's rich, saturated, burnished cognac-brown finish!):
    # Heal remaining scuffs strongly, deepen to rich warm cognac leather, subtle darker burnish on toe tip & welt
    burnish_toe = np.exp(-(((xx - 256.0) / 110.0) ** 2 + ((yy - 95.0) / 85.0) ** 2)) * 0.22
    burnish_edge = np.clip(1.0 - dist_edge / 55.0, 0.0, 1.0) * 0.16
    burnish = np.clip(burnish_toe + burnish_edge, 0.0, 0.32) * leather_mask

    cognac_target = np.array([0.46, 0.21, 0.09], dtype=np.float32)
    pol_base = blur_r * (1.0 - scuff_score[:, :, None] * 0.85) + cognac_target * (scuff_score[:, :, None] * 0.85)
    # Rich cognac tone curve: deep lustrous red-amber brown, crisp shadow depth
    pol_rich = np.stack([
        np.power(np.clip(pol_base[:, :, 0] * 0.96, 0, 1), 1.16) * 0.95,
        np.power(np.clip(pol_base[:, :, 1] * 0.82, 0, 1), 1.38) * 0.82,
        np.power(np.clip(pol_base[:, :, 2] * 0.65, 0, 1), 1.62) * 0.66,
    ], axis=2)
    # Apply subtle burnishing at toe tip and edges for luxury hand-finished patina
    pol_rich = pol_rich * (1.0 - burnish[:, :, None])
    # Re-inject fine leather grain (slightly smoothed where wax fills micro-scratches, keeping authentic pores!)
    pol_rgb = np.clip(pol_rich + high_freq * 0.72, 0.0, 1.0)
    # Clean dark crisp sole rim too (looks freshly dressed!)
    sole_dressed = rgb * 0.62
    pol_rgb = (
        rgb * (1.0 - leather_mask[:, :, None] - sole_rim_f[:, :, None] * (1.0 - leather_mask[:, :, None]))
        + pol_rgb * leather_mask[:, :, None]
        + sole_dressed * (sole_rim_f[:, :, None] * (1.0 - leather_mask[:, :, None]))
    )
    pol_rgb = np.clip(pol_rgb, 0.0, 1.0)

    # Edge color dilation for transparent borders so mipmaps have zero white halo!
    def dilate_edges(img_rgb: np.ndarray, a: np.ndarray) -> np.ndarray:
        out = img_rgb.copy()
        valid = a > 0.15
        for _ in range(6):
            inv = ~valid
            if not np.any(inv):
                break
            # Average from 4 neighbors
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

    dirty_rgb = dilate_edges(dirty_rgb, alpha)
    clean_rgb = dilate_edges(clean_rgb, alpha)
    pol_rgb = dilate_edges(pol_rgb, alpha)

    # Save RGBA albedos (with crisp alpha channel)
    def save_rgba(path, col, a):
        arr = np.concatenate([np.clip(col * 255.0, 0, 255), np.clip(a[:, :, None] * 255.0, 0, 255)], axis=2).astype(np.uint8)
        Image.fromarray(arr, mode="RGBA").save(path, optimize=True)

    save_rgba(os.path.join(OUT_DIR, "shoe_albedo_dirty.png"), dirty_rgb, alpha)
    save_rgba(os.path.join(OUT_DIR, "shoe_albedo_clean.png"), clean_rgb, alpha)
    save_rgba(os.path.join(OUT_DIR, "shoe_albedo_polished.png"), pol_rgb, alpha)

    # Save Height map (grayscale)
    Image.fromarray(np.clip(height_map * 255.0, 0, 255).astype(np.uint8), mode="L").save(
        os.path.join(OUT_DIR, "shoe_height.png"), optimize=True
    )

    # Save Normal map (RGB)
    Image.fromarray(np.clip(normal_rgb * 255.0, 0, 255).astype(np.uint8), mode="RGB").save(
        os.path.join(OUT_DIR, "shoe_normal.png"), optimize=True
    )

    # Save Zone Mask (R=leather, G=toeVampHighlight, B=crevice, A=alpha)
    zone_mask = np.stack([leather_mask, toe_vamp_mask, crevice, alpha], axis=2)
    Image.fromarray(np.clip(zone_mask * 255.0, 0, 255).astype(np.uint8), mode="RGBA").save(
        os.path.join(OUT_DIR, "shoe_mask.png"), optimize=True
    )

    # Save side-by-side preview sheet in scratch for verification
    preview = Image.new("RGB", (512 * 3, 1024), (24, 20, 18))
    bg = Image.new("RGB", (512, 1024), (35, 28, 24))
    p_dirty = Image.composite(Image.fromarray((dirty_rgb * 255).astype(np.uint8)), bg, Image.fromarray((alpha * 255).astype(np.uint8)))
    p_pol = Image.composite(Image.fromarray((pol_rgb * 255).astype(np.uint8)), bg, Image.fromarray((alpha * 255).astype(np.uint8)))
    p_height = Image.fromarray((height_map * 255).astype(np.uint8)).convert("RGB")
    preview.paste(p_dirty, (0, 0))
    preview.paste(p_pol, (512, 0))
    preview.paste(p_height, (1024, 0))
    preview.thumbnail((1024, 683))
    preview.save(os.path.join(OUT_DIR, "_preview_maps.png"))

    print("Generated all 2.5D PBR textures successfully in:", OUT_DIR)
    print("Leather mask coverage:", float(leather_mask.mean()), "Interior coverage:", float(interior_mask.mean()))


if __name__ == "__main__":
    main()
