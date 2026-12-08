#!/usr/bin/env python3
"""Build data/places.json (towns / cities for the map labels and the flight-plan points) from GeoNames cities1000.txt.

Source: GeoNames (https://www.geonames.org), cities with more than 1000 inhabitants or seats of administrative
divisions, licence CC BY 4.0 – the app credits "GeoNames" on the map. The source file is not kept in the repository.
Usage: python3 tools/places_build.py path/to/cities1000.txt [data/places.json]
Output: {"src": ..., "fields": [...], "p": [[name, lat, lon, population, "CC-PROV"], ...]} sorted by population (largest first),
only populated places (feature class P) in the box 35–48.5 N, 5–20.5 E (Italy and the neighbouring countries).
"""
import csv, json, sys
csv.field_size_limit(10**8)
src = sys.argv[1]; out = sys.argv[2] if len(sys.argv) > 2 else 'data/places.json'
# GeoNames gives the English exonym for a few Italian cities: the local name is used (map labels and VFR plan points are Italian)
IT_NAMES = {'Rome': 'Roma', 'Milan': 'Milano', 'Naples': 'Napoli', 'Turin': 'Torino', 'Florence': 'Firenze', 'Venice': 'Venezia', 'Genoa': 'Genova',
            'Padua': 'Padova', 'Mantua': 'Mantova', 'Syracuse': 'Siracusa', 'Leghorn': 'Livorno', 'Sardinia': 'Sardegna'}
rows = []
for r in csv.reader(open(src, encoding='utf8'), delimiter='\t'):
    if len(r) < 15 or r[6] != 'P': continue
    lat, lon = float(r[4]), float(r[5])
    if not (35 <= lat <= 48.5 and 5 <= lon <= 20.5): continue
    if r[7] in ('PPLX', 'PPLH', 'PPLQ', 'PPLW'): continue  # sections of places, historical / abandoned
    cc, prov = r[8], (r[11] if r[8] == 'IT' else '')
    rows.append([IT_NAMES.get(r[1], r[1]) if cc == 'IT' else r[1], round(lat, 4), round(lon, 4), int(r[14] or 0), cc + ('-' + prov if prov else '')])
rows.sort(key=lambda x: -x[3])
json.dump({'src': 'GeoNames cities1000 (CC BY 4.0, https://www.geonames.org)', 'fields': ['name', 'lat', 'lon', 'pop', 'cc'], 'p': rows},
          open(out, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print(len(rows), 'places ->', out)
