"""Build supabase/dev_seed_ghana_hospitals.sql: named hospitals in Ghana from OpenStreetMap, with MADE-UP facilities.

Real: name and position (OpenStreetMap, ODbL), region and district (geoBoundaries).
Made up: services, opening hours and beds. Every name starts with TEST so nobody reads them as real.

Usage: python3 scripts/gen_test_hospitals.py hosp.json ADM1.geojson ADM2.geojson
  hosp.json: Overpass `nwr["amenity"="hospital"]["name"](area.gh); out center tags;`
"""

import hashlib
import json
import random
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "supabase" / "dev_seed_ghana_hospitals.sql"
ALL = ["tb_rapid_test", "tb_treatment", "chest_xray", "oxygen", "inpatient", "ambulance",
       "eye_clinic", "retina_laser", "retina_injection"]
WEEKDAYS = ("mon", "tue", "wed", "thu", "fri")


def inside(x, y, ring):
    hit = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:] + ring[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def place(lng, lat, features):
    for f in features:
        g = f["geometry"]
        for poly in g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]:
            if inside(lng, lat, poly[0]) and not any(inside(lng, lat, hole) for hole in poly[1:]):
                return f["properties"]["shapeName"]
    return ""


def mock(key, name):
    """Invented services, hours and beds; the same hospital always gets the same ones."""
    r = random.Random(hashlib.sha256(key.encode()).digest())
    low = name.lower()
    if any(w in low for w in ("psychiatric", "dental", "maternity", "herbal", "eye ", "optical", "fertility")):
        return ["inpatient"], {d: [["08:00", "17:00"]] for d in WEEKDAYS}, 0, 0, None
    if "teaching" in low or "regional" in low or "military" in low:
        tier = "large"
    elif any(w in low for w in ("district", "municipal", "government", "general", "metropolitan")):
        tier = "district"
    else:
        tier = r.choices(["district", "community", "basic"], weights=[2, 5, 3])[0]
    if tier == "large":
        services, beds, hours = list(ALL), r.randrange(150, 401, 10), {"always": True}
    elif tier == "district":
        services, beds, hours = ALL[:5] + r.sample(ALL[5:7], r.randint(0, 2)), r.randrange(40, 121, 10), {"always": True}
    else:
        services = r.sample(ALL[:5], r.randint(2, 4)) if tier == "community" else ["tb_rapid_test"]
        beds = r.choice([0, 10, 20]) if tier == "community" else 0
        close = r.choice(["17:00", "19:00", "21:00"])
        hours = {d: [["08:00", close]] for d in WEEKDAYS}
    free = r.randint(0, max(beds // 4, 0))
    age = r.choice([1, 2, 5, 8, 20, 30]) if beds else None
    return services, hours, beds, free, age


def quote(s):
    return "'" + s.replace("'", "''") + "'"


def build(elements, regions, districts):
    rows, used = [], set()
    for e in sorted(elements, key=lambda e: (e["tags"]["name"].lower(), e["type"], e["id"])):
        lat, lng = e.get("lat", e.get("center", {}).get("lat")), e.get("lon", e.get("center", {}).get("lon"))
        if lat is None:
            continue
        name = " ".join(e["tags"]["name"].split())[:130]
        district, region = place(lng, lat, districts), place(lng, lat, regions).removesuffix(" Region")
        label, n = f"TEST {name}", 2
        if label.lower() in used and district:
            label = f"TEST {name} ({district})"
        while label.lower() in used:
            label, n = f"TEST {name} ({n})", n + 1
        used.add(label.lower())
        services, hours, beds, free, age = mock(f"{e['type']}/{e['id']}", name)
        updated = "null" if age is None else f"now() - interval '{age} hours'"
        rows.append(f"    ({quote(label)}, {quote(district)}, {quote(region)}, {lat:.5f}, {lng:.5f}, '', "
                    f"{quote(json.dumps(hours, separators=(',', ':')))}::jsonb, '{{{','.join(services)}}}', "
                    f"{beds}, {free}, {updated})")
    return rows


def main(argv):
    elements, adm1, adm2 = (json.loads(Path(p).read_text()) for p in argv)
    rows = build(elements["elements"], adm1["features"], adm2["features"])
    OUT.write_text(f"""-- DEV/TEST ONLY. Run in Dashboard > SQL Editor. Built by scripts/gen_test_hospitals.py.
-- WARNING: the live app uses the dev project, so these rows show there, marked as made up.
-- {len(rows)} named hospitals in Ghana.
--
--  * REAL: names and positions, from OpenStreetMap (c) OpenStreetMap contributors, ODbL
--    (https://www.openstreetmap.org/copyright). Region and district from geoBoundaries
--    (https://www.geoboundaries.org; ADM1 CC BY-SA 2.0, ADM2 CC BY 4.0).
--  * MADE UP: services, opening hours, bed counts and their age. They are not the hospitals' real
--    figures and must never guide a real referral. Every name starts with "TEST".
--  * No phone numbers, so nothing can be dialled by mistake. services_confirmed_at stays null.
--  * To remove them all: delete from public.facilities where name like 'TEST %' and phone = '';
--    (a row already used by a referral or an account cannot be deleted; rename or keep it).
insert into public.facilities(name, district, region, lat, lng, phone, opening_hours, services, beds_total, beds_free, beds_updated_at)
values
""" + ",\n".join(rows) + """
on conflict (name) do nothing;

select count(*) as test_facilities from public.facilities where name like 'TEST %';
""")
    print(len(rows), "rows ->", OUT)


if __name__ == "__main__":
    main(sys.argv[1:])
