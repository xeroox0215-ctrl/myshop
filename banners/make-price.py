#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Прайс-картинка в стиле баннера (ч/б стекло, переливающаяся обводка).

Выход:
  banners/price.png       — 1080x1350, тёмный фон + карточка
  banners/price-card.png  — только карточка, прозрачный фон
"""

import math
import os

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

W, H = 1080, 1350
S = 2  # суперсэмплинг

INK = (243, 244, 247)
DIM = (145, 149, 159)
SOFT = (205, 208, 216)


def FB(size):
    return ImageFont.truetype(os.path.join(ROOT, "assets/fonts/DejaVuSans-Bold.ttf"), int(size * S))


def FR(size):
    return ImageFont.truetype(os.path.join(ROOT, "assets/fonts/DejaVuSans.ttf"), int(size * S))


def has_glyph(font, ch):
    def render(c):
        im = Image.new("L", (int(140 * S), int(140 * S)), 0)
        ImageDraw.Draw(im).text((int(20 * S), int(20 * S)), c, font=font, fill=255)
        return im.tobytes()

    return render(ch) != render("\ue000")


RUB = "₽" if has_glyph(FB(30), "₽") else "руб"


def vgrad(size, c1, c2):
    w, h = size
    g = Image.new("RGB", (1, h))
    for y in range(h):
        t = y / max(1, h - 1)
        g.putpixel((0, y), tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3)))
    return g.resize((w, h), Image.BILINEAR)


def hgrad(size, stops):
    """stops: [(pos, (r,g,b)), ...] по 0..1"""
    w, h = size
    g = Image.new("RGB", (w, 1))
    for x in range(w):
        t = x / max(1, w - 1)
        prev = stops[0]
        nxt = stops[-1]
        for i in range(len(stops) - 1):
            if stops[i][0] <= t <= stops[i + 1][0]:
                prev, nxt = stops[i], stops[i + 1]
                break
        span = max(1e-6, nxt[0] - prev[0])
        k = (t - prev[0]) / span
        g.putpixel((x, 0), tuple(int(prev[1][i] + (nxt[1][i] - prev[1][i]) * k) for i in range(3)))
    return g.resize((w, h), Image.BILINEAR)


def radial(w, h, cx, cy, c1, c2):
    gw, gh = 96, 120
    im = Image.new("RGB", (gw, gh))
    px = im.load()
    for j in range(gh):
        for i in range(gw):
            x, y = i / (gw - 1), j / (gh - 1)
            d = min(1.0, (math.hypot((x - cx) * 0.78, y - cy) / 0.72) ** 1.15)
            px[i, j] = tuple(int(c1[k] + (c2[k] - c1[k]) * d) for k in range(3))
    return im.resize((w, h), Image.BICUBIC)


def rmask(size, box, r):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle(
        [box[0] * S, box[1] * S, box[2] * S, box[3] * S], radius=r * S, fill=255
    )
    return m


def tracked_len(text, font, tracking):
    return sum(font.getlength(ch) for ch in text) + tracking * S * max(0, len(text) - 1)


def draw_tracked(d, xy, text, font, fill, tracking):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=font, fill=fill)
        x += font.getlength(ch) + tracking * S


def text_mask(canvas_size, text, font, tracking, x, y, right=None):
    m = Image.new("L", canvas_size, 0)
    d = ImageDraw.Draw(m)
    if right is not None:
        x = (right * S - tracked_len(text, font, tracking)) / S
    draw_tracked(d, (x * S, y * S), text, font, 255, tracking)
    return m


def sparkle(d, cx, cy, r, fill, k=0.34):
    cx, cy, r = cx * S, cy * S, r * S
    pts = [
        (cx, cy - r), (cx + r * k, cy - r * k), (cx + r, cy), (cx + r * k, cy + r * k),
        (cx, cy + r), (cx - r * k, cy + r * k), (cx - r, cy), (cx - r * k, cy - r * k),
    ]
    d.polygon(pts, fill=fill)


SECTIONS = [
    ("PVP КИТЫ", [
        ("Сет З5 + Вива", f"75 зв. · 50 {RUB} · 35 грн", None),
        ("Сет Нерка + ПБ + расходы", f"200 зв. · 150 {RUB} · 150 грн", None),
    ]),
    ("КОНФИГИ", [
        ("Ware Client", f"100 зв. · 100 {RUB} · 70 грн", "скоро в официальном магазине Ware"),
    ]),
    ("РЕКЛАМА В ТГК", [
        ("1 день", f"50 зв. · 30 {RUB} · 20 грн", None),
        ("3 дня", f"100 зв. · 100 {RUB} · 65 грн", None),
        ("7 дней", f"200 зв. · 150 {RUB} · 100 грн", None),
    ]),
]


def build(with_bg=True):
    size = (W * S, H * S)
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))

    if with_bg:
        canvas.paste(radial(size[0], size[1], 0.52, 0.44, (36, 40, 47), (8, 9, 12)), (0, 0))

    # --- карточка ---
    card = (56, 72, 1024, 1278)
    card_r = 52
    cmask = rmask(size, card, card_r)

    # свечение вокруг
    halo = cmask.filter(ImageFilter.GaussianBlur(56 * S))
    halo = halo.point(lambda v: int(v * 0.30))
    glow_layer = Image.new("RGBA", size, (240, 240, 245, 0))
    glow_layer.putalpha(halo)
    canvas = Image.alpha_composite(canvas, glow_layer)

    # заливка карточки
    fill = vgrad(size, (26, 27, 32), (8, 8, 10)).convert("RGBA")
    canvas.paste(fill, (0, 0), cmask)

    # диагональный блик
    band = Image.new("L", size, 0)
    bd = ImageDraw.Draw(band)
    x0 = 300
    bd.polygon(
        [
            (x0 * S, 60 * S), ((x0 + 210) * S, 60 * S),
            ((x0 + 210 + 330) * S, 1300 * S), ((x0 + 330) * S, 1300 * S),
        ],
        fill=255,
    )
    band = band.filter(ImageFilter.GaussianBlur(46 * S)).point(lambda v: int(v * 0.16))
    band = ImageChops.multiply(band, cmask)
    sheen = Image.new("RGBA", size, (255, 255, 255, 0))
    sheen.putalpha(band)
    canvas = Image.alpha_composite(canvas, sheen)

    # градиентная обводка
    inner = rmask(size, (card[0] + 2, card[1] + 2, card[2] - 2, card[3] - 2), card_r - 2)
    ring = ImageChops.subtract(cmask, inner)
    ring_grad = hgrad(
        size,
        [(0.0, (255, 255, 255)), (0.16, (120, 122, 130)), (0.42, (255, 255, 255)),
         (0.60, (110, 112, 120)), (0.80, (238, 238, 242)), (1.0, (150, 152, 160))],
    ).convert("RGBA")
    canvas.paste(ring_grad, (0, 0), ring)

    d = ImageDraw.Draw(canvas)
    xl, xr = 132, 948

    # --- шапка ---
    kick = FB(20)
    draw_tracked(d, (xl * S, 146 * S), "XEROOX SHOP", kick, DIM + (255,), 6)
    draw_tracked(d, (0, 0), "", kick, DIM + (255,), 0)

    title = FB(88)
    tm = text_mask(size, "ПРАЙС", title, 1, xl, 172)
    canvas.paste(
        hgrad(size, [(0.0, (255, 255, 255)), (0.42, (176, 181, 192)), (0.85, (255, 255, 255))]).convert("RGBA"),
        (0, 0), tm,
    )

    # линия под шапкой
    rule = Image.new("RGBA", size, (255, 255, 255, 0))
    rd = ImageDraw.Draw(rule)
    rd.rectangle([xl * S, int(310 * S), xr * S, int(311.4 * S)], fill=(255, 255, 255, 52))
    rule = rule.filter(ImageFilter.GaussianBlur(0.6 * S))
    canvas = Image.alpha_composite(canvas, rule)
    d = ImageDraw.Draw(canvas)

    # --- секции ---
    y = 360
    sec_font = FB(23)
    name_font = FR(29)
    note_font = FR(19)

    for idx, (label, rows) in enumerate(SECTIONS):
        if idx:
            y += 40
            sep = Image.new("RGBA", size, (255, 255, 255, 0))
            sd = ImageDraw.Draw(sep)
            sd.rectangle([xl * S, int((y - 22) * S), xr * S, int((y - 21) * S)], fill=(255, 255, 255, 30))
            canvas = Image.alpha_composite(canvas, sep)
            d = ImageDraw.Draw(canvas)
            y += 18

        sparkle(d, xl + 8, y + 14, 8.5, (255, 255, 255, 235))
        draw_tracked(d, ((xl + 28) * S, y * S), label, sec_font, INK + (255,), 5)
        y += 46 + 20

        for name, price, note in rows:
            pw = 29
            while pw > 20:
                pf = FB(pw)
                if name_font.getlength(name) + tracked_len(price, pf, 0) < (xr - xl - 20) * S:
                    break
                pw -= 1
            pf = FB(pw)
            d.text((xl * S, (y + (29 - pw) * 0.5) * S), name, font=name_font, fill=(232, 234, 239, 255))
            pm = text_mask(size, price, pf, 0, 0, y + (29 - pw) * 0.5, right=xr)
            canvas.paste(
                hgrad(size, [(0, (255, 255, 255)), (0.55, (214, 217, 224)), (1, (255, 255, 255))]).convert("RGBA"),
                (0, 0), pm,
            )
            y += 58
            if note:
                d.text((xl * S, (y - 14) * S), note, font=note_font, fill=DIM + (255,))
                y += 30

    # --- кнопка ---
    btn_font = FB(25)
    btn_text = "ЗАКАЗ  →  @xeroox9"
    bw = tracked_len(btn_text, btn_font, 1.2) / S + 92
    bh = 78
    by = 1092
    bx = (W - bw) / 2
    bmask = rmask(size, (bx, by, bx + bw, by + bh), bh / 2)

    bglow = bmask.filter(ImageFilter.GaussianBlur(30 * S)).point(lambda v: int(v * 0.35))
    bl = Image.new("RGBA", size, (255, 255, 255, 0))
    bl.putalpha(bglow)
    canvas = Image.alpha_composite(canvas, bl)

    pill = Image.new("RGBA", size, (0, 0, 0, 0))
    pill.paste(hgrad(size, [(0, (255, 255, 255)), (0.5, (232, 233, 238)), (1, (255, 255, 255))]).convert("RGBA"),
               (0, 0), bmask)
    canvas = Image.alpha_composite(canvas, pill)
    d = ImageDraw.Draw(canvas)
    draw_tracked(d, ((bx + 46) * S, (by + 25) * S), btn_text, btn_font, (10, 10, 12, 255), 1.2)

    # подпись под кнопкой: тгк
    ch_font = FB(20)
    ch_text = "тгк  @xerooxbustkfg"
    ch_mode = Image.new("L", size, 0)
    ch_w = tracked_len(ch_text, ch_font, 3)
    draw_tracked(
        ImageDraw.Draw(ch_mode), ((W * S - ch_w) / 2, 1186 * S), ch_text, ch_font, 255, 3
    )
    canvas.paste(
        hgrad(size, [(0, (150, 154, 164)), (0.5, (206, 210, 219)), (1, (150, 154, 164))]).convert("RGBA"),
        (0, 0), ch_mode,
    )

    return canvas.resize((W, H), Image.LANCZOS)


def main():
    build(True).save(os.path.join(HERE, "price.png"), optimize=True)
    build(False).save(os.path.join(HERE, "price-card.png"), optimize=True)
    print("ok")


if __name__ == "__main__":
    main()
