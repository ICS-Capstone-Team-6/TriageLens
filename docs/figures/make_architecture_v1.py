"""Draw docs/figures/architecture-v1.svg: TriageLens v1.0 as built (16 Dec 2026).

Shows the learned-component boundaries, what goes in and comes out, and the data
pipeline, on a fixed 16:9 grid so it fits one slide. Every box was checked against
the code: apps/pwa/src/inference/worker.ts, src/App.tsx, src/lib/{triage,config,
records,alerts}.ts, public/config/*.json and ml/export/README.md.

Run:  python3 docs/figures/make_architecture_v1.py
      rsvg-convert -z 2 docs/figures/architecture-v1.svg -o docs/figures/architecture-v1.png
"""
from pathlib import Path
from xml.sax.saxutils import escape

W, H = 1600, 900
INK, MUTED = "#1e293b", "#475569"
RED, GREEN, PURPLE, AMBER, BLUE = "#c0392b", "#2e7d4f", "#6a3fc0", "#b45309", "#1f6fb5"
out: list[str] = []


def text(x, y, s, size=12.5, weight="normal", fill=INK, anchor="middle", style="normal"):
    out.append(f'<text x="{x}" y="{y}" font-size="{size}" font-weight="{weight}" font-style="{style}" '
               f'fill="{fill}" text-anchor="{anchor}">{escape(s)}</text>')


def band(x, y, w, h, colour, fill, title, sub=""):
    out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="14" fill="{fill}" stroke="{colour}" stroke-width="2"/>')
    text(x + 16, y + 24, title, 16, "bold", colour, "start")
    if sub:
        text(x + 16 + 9.3 * len(title), y + 24, sub, 13, "normal", MUTED, "start")


def box(x, y, w, h, title, lines, fill="#ffffff", stroke=MUTED, title_fill=INK, dash=None, shape="rect"):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    if shape == "db":
        out.append(f'<path d="M{x},{y+8} v{h-16} a{w/2},8 0 0 0 {w},0 v{-(h-16)}" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>')
        out.append(f'<ellipse cx="{x+w/2}" cy="{y+8}" rx="{w/2}" ry="8" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>')
    else:
        out.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="9" fill="{fill}" stroke="{stroke}" stroke-width="1.5"{d}/>')
    n = 1 + len(lines)
    top = y + h / 2 - (n - 1) * 8.5 + 4.5
    text(x + w / 2, top, title, 13.5, "bold", title_fill)
    for i, ln in enumerate(lines):
        text(x + w / 2, top + 17 * (i + 1), ln, 12)


def arrow(pts, colour=MUTED, dash=None, width=1.6, label=None, lx=None, ly=None, lanchor="middle", lsize=11.5):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    p = " ".join(f"{a},{b}" for a, b in pts)
    mid = {MUTED: "m", RED: "r", GREEN: "g", PURPLE: "p", AMBER: "a"}[colour]
    out.append(f'<polyline points="{p}" fill="none" stroke="{colour}" stroke-width="{width}"{d} marker-end="url(#{mid})"/>')
    if label:
        for i, ln in enumerate(label.split("\n")):
            text(lx, ly + 14 * i, ln, lsize, "normal", colour, lanchor)


# Markers
defs = ['<defs>']
for k, c in {"m": MUTED, "r": RED, "g": GREEN, "p": PURPLE, "a": AMBER}.items():
    defs.append(f'<marker id="{k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
                f'<path d="M0,0 L10,5 L0,10 z" fill="{c}"/></marker>')
defs.append('</defs>')

text(30, 30, "TriageLens v1.0 as built", 20, "bold", INK, "start")
text(285, 30, "Red dashed boxes are the learned components. Everything else is ordinary code.", 13.5, "normal", MUTED, "start")

# ---------------- Phone band ----------------
band(20, 46, 1560, 352, BLUE, "#eaf4fc", "Clinic phone", "  installable web app in Chrome; screening works with no internet after one online load")
Y1 = 104
box(40, Y1, 170, 76, "Capture", ["camera or upload", "age band; under 15 refused"])
box(250, Y1, 190, 76, "Quality check", ["rules, not AI: blur, glare,", "exposure, framing, size"])
box(480, Y1, 190, 76, "Preprocess", ["cxr-pre-2: stretch to", "320 x 320, normalise"])
# Learned component 1
out.append(f'<rect x="712" y="66" width="318" height="232" rx="12" fill="#fdecec" stroke="{RED}" stroke-width="2.6" stroke-dasharray="9 6"/>')
text(871, 88, "LEARNED COMPONENT 1", 14, "bold", RED)
text(871, 105, "ONNX Runtime Web, in a Web Worker", 12, "normal", RED)
box(737, Y1 + 12, 268, 92, "cxr-tb-pneu", ["EfficientNet-Lite0, two outputs", "fp32, 12.83 MB", "SHA-256 checked before load"],
    fill="#f9d0d0", stroke=RED, title_fill=RED)
text(722, 232, "IN:  float32 image tensor [1, 3, 320, 320]", 12, "bold", RED, "start")
text(722, 250, "OUT: TB logit, pneumonia logit, feature map", 12, "bold", RED, "start")
text(722, 270, "No zone is decided here.", 11.5, "normal", MUTED, "start", "italic")
text(722, 287, "The feature map becomes the referral heatmap.", 11.5, "normal", MUTED, "start", "italic")
box(1070, Y1, 230, 76, "Triage rules", ["code, not AI: 2 cuts per condition", "case zone = worse of the two"])
box(1340, Y1, 225, 76, "Result", ["Refer now | Not sure | Low risk", "colour + icon + words"], fill="#e8f5e9", stroke=GREEN)
text(1452, Y1 + 96, "\"Screening support only.", 11.5, "normal", GREEN, style="italic")
text(1452, Y1 + 110, "A clinician decides.\"", 11.5, "normal", GREEN, style="italic")

Y2 = 300
box(250, Y2, 190, 70, "Retake", ["reason shown", "no zone, no result"], fill="#fff4e5", stroke=AMBER, title_fill=AMBER)
out.append(f'<rect x="470" y="306" width="232" height="86" rx="10" fill="#fdecec" stroke="{RED}" stroke-width="2.2" stroke-dasharray="9 6"/>')
text(586, 324, "LEARNED COMPONENT 2", 12.5, "bold", RED)
text(586, 342, "Moonshine tiny, offline speech", 12, "bold", RED)
text(586, 359, "clinician dictation, on the phone", 11.5)
text(586, 376, "IN: audio  OUT: text; hash checked", 11.5, "bold", RED)
box(1070, Y2, 230, 70, "Symptom question", ["cough, fever, night sweats, weight", "loss. Can raise a zone, never lower"])
box(1360, Y2 - 6, 190, 80, "Case log", ["IndexedDB, written at", "capture; stays on phone"], fill="#fff9c4", shape="db")

arrow([(210, Y1 + 38), (248, Y1 + 38)])
arrow([(440, Y1 + 38), (478, Y1 + 38)], label="passes", lx=459, ly=Y1 + 30, lsize=10.5)
arrow([(345, Y1 + 76), (345, Y2 - 2)], AMBER, label="fails", lx=352, ly=Y1 + 130, lanchor="start")
arrow([(670, Y1 + 38), (735, Y1 + 38)], RED, width=2.6)
arrow([(1005, Y1 + 38), (1068, Y1 + 38)], RED, width=2.6)
arrow([(1185, Y2), (1185, Y1 + 78)])
arrow([(1300, Y1 + 38), (1338, Y1 + 38)])
arrow([(1452, Y1 + 120), (1452, Y2 - 8)])

# ---------------- Online band ----------------
band(20, 418, 1560, 282, GREEN, "#eefaf2", "Online only", "  sign-in, records, monitoring, model download")
R1, R2 = 466, 606
box(760, R1, 200, 64, "Model file host", ["fp32 file, never in git"])
box(1070, R1, 230, 64, "Vercel (HTTPS)", ["app, thresholds file bound", "to the model hash, drift ref."])
box(1355, R1 + 18, 200, 80, "Supabase", ["sign-in; Postgres with RLS;", "referral image storage"], fill="#fff9c4", shape="db")
box(1340, R2, 225, 84, "Monitoring page", ["drift (PSI 0.2), Not sure > 60%,", "quality fails > 30%, p95 > 4 s,", "reviewer miss: warning lines"])
# Learned components 3 and 4 (clinician dictation, online)
out.append(f'<rect x="40" y="456" width="680" height="226" rx="12" fill="#fdecec" stroke="{RED}" stroke-width="2.2" stroke-dasharray="9 6"/>')
text(380, 478, "LEARNED COMPONENTS 3 AND 4: clinician dictation, online", 13.5, "bold", RED)
box(60, 494, 250, 108, "Google speech", ["browser speech recognition", "when online; audio goes", "to Google (consent hint)"],
    fill="#f9d0d0", stroke=RED, title_fill=RED)
box(330, 494, 370, 108, "MedGemma on Modal (via Edge Function)", ["key points from the dictated text", "each point must quote the transcript", "can only add red flags, never remove one", "hidden if it uses a forbidden word"],
    fill="#f9d0d0", stroke=RED, title_fill=RED)
text(185, 630, "IN: audio  OUT: text", 12, "bold", RED)
text(515, 630, "IN: text  OUT: key points with quotes", 12, "bold", RED)
text(515, 650, "Off in a real build unless switched on", 11.5, "normal", MUTED, style="italic")
text(380, 674, "None of these is in the screening path. They never change a zone.", 11.5, "normal", MUTED, style="italic")

arrow([(860, R1), (860, 300)], GREEN, dash="6 4", label="download once, hash must match", lx=868, ly=412, lanchor="start")
arrow([(1300, R1 + 20), (1320, R1 + 20), (1320, Y1 + 62), (1302, Y1 + 62)], GREEN, dash="6 4", label="thresholds", lx=1312, ly=412, lanchor="end")
arrow([(1565, Y1 + 50), (1572, Y1 + 50), (1572, R1 + 56), (1557, R1 + 56)], GREEN, dash="6 4",
      label="Screening: numbers only, no image\n(zones, scores, versions, quality, timings)\nReferral, with consent: image + heatmap,\nencrypted for the receiving facility", lx=1562, ly=432, lanchor="end", lsize=11)
arrow([(1455, R1 + 98), (1455, R2 - 2)], GREEN)

# ---------------- ML pipeline band ----------------
band(20, 718, 1560, 164, PURPLE, "#f5f0fc", "ML pipeline", "  team only, on Modal GPUs; never talks to a phone")
P = 770
box(40, P, 250, 80, "Public data", ["Shenzhen v2 (TB), RSNA v1 (pneumonia)", "patient-level splits, committed manifests"])
box(330, P, 190, 80, "Train", ["masked loss: each film", "trains its own task; 3 seeds"])
box(740, P, 240, 80, "Export", ["ONNX fp32 (ships)", "int8 tried: TB AUROC drop", "0.035, above 0.03 floor"])
box(1050, P, 270, 80, "Set cuts", ["validation data only", "95% sensitivity, 95% specificity", "file names the model hash"])
box(1360, P, 205, 80, "Test", ["internal test set,", "scored once"])
arrow([(290, P + 40), (328, P + 40)], PURPLE)
arrow([(520, P + 40), (738, P + 40)], PURPLE)
arrow([(980, P + 40), (1048, P + 40)], PURPLE)
arrow([(1320, P + 40), (1358, P + 40)], PURPLE)
arrow([(860, P), (860, R1 + 66)], PURPLE, width=2, label="fp32 file", lx=868, ly=P - 16, lanchor="start")
arrow([(1185, P), (1185, R1 + 66)], PURPLE, width=2, label="thresholds JSON", lx=1192, ly=P - 16, lanchor="start")

svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" '
       f'font-family="Helvetica, Arial, sans-serif">', '<rect width="100%" height="100%" fill="#ffffff"/>',
       *defs, *out, '</svg>']
Path(__file__).with_name("architecture-v1.svg").write_text("\n".join(svg) + "\n")
