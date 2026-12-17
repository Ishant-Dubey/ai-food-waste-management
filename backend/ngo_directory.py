"""Verified NGO & food donation organization discovery helpers for FastAPI parity."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import math
import os
import re
import urllib.error
import urllib.parse
import urllib.request

USER_AGENT = "VerdantFoodWasteAdvisory/1.0 (+https://verdant-waste.vercel.app)"
FOOD_CATEGORIES = ("Bakery", "Dairy", "Fruits", "Meat", "Prepared Food", "Vegetables")
FOOD_RELEVANT_RE = re.compile(
    r"\b(food|meal|meals|pantry|kitchen|soup|hunger|feed|feeding|rescue|surplus|nutrition|bread|harvest|community fridge|foodbank|ration|shelter|annakshetra|akshaya|robin hood|roti)\b",
    re.IGNORECASE,
)


def _normalize_text(value: str | None) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", str(value or "").lower())).strip()


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lon / 2) ** 2
    )
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(r * c, 2)


def _fetch_json(
    url: str,
    *,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    data: bytes | None = None,
    timeout: float = 5.5,
) -> object:
    req_headers = {"User-Agent": USER_AGENT, "Accept": "application/json", **(headers or {})}
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _sanitize_url(raw: str | None) -> str | None:
    val = str(raw or "").strip()
    if not val or val.lower().startswith(("javascript:", "data:")):
        return None
    if not re.match(r"^https?://", val, re.IGNORECASE):
        val = f"https://{val}"
    parsed = urllib.parse.urlparse(val)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    return val


def _sanitize_phone(raw: str | None) -> str | None:
    display = str(raw or "").split(";")[0].strip()
    if not display:
        return None
    digits = re.sub(r"\D", "", display)
    return display if len(digits) >= 6 else None


def _sanitize_email(raw: str | None) -> str | None:
    val = str(raw or "").split(";")[0].strip()
    if not val:
        return None
    return val if re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", val) else None


def _extract_social_links(tags: dict) -> list[dict[str, str]]:
    specs = [
        ("Facebook", tags.get("contact:facebook") or tags.get("facebook"), "https://www.facebook.com/"),
        ("Instagram", tags.get("contact:instagram") or tags.get("instagram"), "https://www.instagram.com/"),
        ("X / Twitter", tags.get("contact:twitter") or tags.get("twitter"), "https://x.com/"),
        ("LinkedIn", tags.get("contact:linkedin") or tags.get("linkedin"), "https://www.linkedin.com/"),
    ]
    links: list[dict[str, str]] = []
    for platform, raw, base_url in specs:
        if not raw:
            continue
        trimmed = str(raw).strip()
        url = _sanitize_url(trimmed if re.match(r"^https?://", trimmed, re.I) else f"{base_url}{trimmed.lstrip('@')}")
        if url:
            links.append({"platform": platform, "url": url})
    return links


def _match_food_categories(text: str) -> list[str]:
    lower = text.lower()
    if not lower:
        return []
    matched: list[str] = []
    if re.search(r"\b(bread|bakery|pastry|pastries|baked|biscuit|cake|flour|cereal)\b", lower):
        matched.append("Bakery")
    if re.search(r"\b(milk|dairy|cheese|yogurt|butter|uht)\b", lower):
        matched.append("Dairy")
    if re.search(r"\b(fruit|fruits|apple|banana|citrus|produce)\b", lower):
        matched.append("Fruits")
    if re.search(r"\b(meat|chicken|poultry|beef|fish|protein|halal)\b", lower):
        matched.append("Meat")
    if re.search(r"\b(prepared|cooked|hot meal|meals|soup|catering|ready to eat|tray)\b", lower):
        matched.append("Prepared Food")
    if re.search(r"\b(veg|vegetable|vegetables|greens|salad|potato|produce)\b", lower):
        matched.append("Vegetables")
    return matched


def _classify_osm_acceptance(tags: dict, org_type: str) -> dict:
    explicit_text = " ".join(
        str(x)
        for x in (tags.get("food"), tags.get("food:type"), tags.get("description"), tags.get("note"), tags.get("social_facility:for"))
        if x
    )
    explicit = _match_food_categories(explicit_text)
    if explicit:
        return {
            "accepted_food_types": explicit,
            "accepted_food_verified": True,
            "accepted_food_note": tags.get("description") or f"Listed OSM focus: {explicit_text[:140]}",
        }

    sf = str(tags.get("social_facility") or "").lower()
    amenity = str(tags.get("amenity") or "").lower()
    if sf == "soup_kitchen" or org_type == "Soup Kitchen":
        return {
            "accepted_food_types": ["Prepared Food", "Vegetables", "Fruits", "Bakery"],
            "accepted_food_verified": False,
            "accepted_food_note": "Soup kitchen classification — verify hot/chilled prepared food acceptance before dispatch.",
        }
    if sf == "food_bank" or org_type == "Food Bank":
        return {
            "accepted_food_types": ["Bakery", "Fruits", "Vegetables", "Dairy"],
            "accepted_food_verified": False,
            "accepted_food_note": "Food bank directory listing — confirm chilled/perishable cold-chain capacity directly.",
        }
    if amenity == "food_sharing" or sf == "food_sharing" or org_type == "Community Food Sharing":
        return {
            "accepted_food_types": ["Bakery", "Fruits", "Vegetables"],
            "accepted_food_verified": False,
            "accepted_food_note": "Community food-sharing point — check local cold-storage rules before placing perishables.",
        }
    return {
        "accepted_food_types": [],
        "accepted_food_verified": False,
        "accepted_food_note": "NGO / charity directory entry — contact organization to confirm accepted surplus food categories.",
    }


def _detect_osm_org_type(tags: dict, fallback: str = "") -> str:
    sf = str(tags.get("social_facility") or "").lower()
    amenity = str(tags.get("amenity") or "").lower()
    office = str(tags.get("office") or "").lower()
    if sf == "food_bank":
        return "Food Bank"
    if sf == "soup_kitchen":
        return "Soup Kitchen"
    if amenity == "food_sharing" or sf == "food_sharing":
        return "Community Food Sharing"
    if office == "charity" or fallback == "charity":
        return "Registered Charity"
    if office == "ngo" or fallback == "ngo":
        return "NGO / Nonprofit"
    if amenity == "social_facility" or fallback == "social_facility":
        return "Social Support Facility"
    return "Community Organization"


def _detect_osm_pickup(tags: dict) -> bool:
    yes_vals = {"yes", "true", "1"}
    return any(
        str(tags.get(k) or "").lower() in yes_vals
        for k in ("pickup", "service:pickup", "collection", "food:pickup")
    )


def _format_osm_address(tags: dict, addr_obj: dict | None, fallback_display: str = "") -> str:
    parts: list[str] = []
    addr = addr_obj or {}
    street = " ".join(x for x in (tags.get("addr:housenumber") or addr.get("house_number"), tags.get("addr:street") or addr.get("road")) if x).strip()
    if street:
        parts.append(street)
    locality = tags.get("addr:suburb") or tags.get("addr:neighbourhood") or addr.get("suburb") or addr.get("neighbourhood") or ""
    if locality:
        parts.append(locality)
    city = tags.get("addr:city") or tags.get("addr:town") or addr.get("city") or addr.get("town") or addr.get("village") or addr.get("county") or ""
    if city:
        parts.append(city)
    region = " ".join(x for x in (tags.get("addr:state") or addr.get("state"), tags.get("addr:postcode") or addr.get("postcode")) if x).strip()
    if region:
        parts.append(region)
    deduped = list(dict.fromkeys(str(p).strip() for p in parts if str(p).strip()))
    if deduped:
        return ", ".join(deduped)
    if fallback_display:
        return ", ".join(s.strip() for s in fallback_display.split(",")[:4] if s.strip())
    return ""


def resolve_search_location(location: str = "", lat: float | None = None, lon: float | None = None) -> dict:
    if lat is not None and lon is not None:
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            return {"error": "Coordinates must be valid latitude (-90..90) and longitude (-180..180).", "status": 422}
        display_name = f"{round(lat, 4)}, {round(lon, 4)}"
        city = ""
        country_code = ""
        try:
            qs = urllib.parse.urlencode({"lat": lat, "lon": lon, "format": "jsonv2", "addressdetails": 1})
            rev = _fetch_json(f"https://nominatim.openstreetmap.org/reverse?{qs}", timeout=4.5)
            addr = rev.get("address") if isinstance(rev, dict) else None
            if isinstance(addr, dict):
                country_code = str(addr.get("country_code") or "").lower()
                city = addr.get("city") or addr.get("town") or addr.get("village") or addr.get("suburb") or ""
                parts = list(dict.fromkeys(p for p in (city, addr.get("state"), addr.get("country")) if p))
                if parts:
                    display_name = ", ".join(parts)
        except Exception:
            pass
        return {"data": {"lat": lat, "lon": lon, "display_name": display_name, "city": city, "country_code": country_code}}

    trimmed = location.strip()
    if len(trimmed) < 2:
        return {"error": "Enter a city, neighborhood, or postal code, or share your current coordinates.", "status": 422}

    try:
        qs = urllib.parse.urlencode({"q": trimmed, "format": "jsonv2", "addressdetails": 1, "limit": 1})
        res = _fetch_json(f"https://nominatim.openstreetmap.org/search?{qs}", timeout=5.5)
        if isinstance(res, list) and res:
            top = res[0]
            addr = top.get("address") or {}
            return {
                "data": {
                    "lat": float(top["lat"]),
                    "lon": float(top["lon"]),
                    "display_name": top.get("display_name") or trimmed,
                    "city": addr.get("city") or addr.get("town") or addr.get("village") or addr.get("state") or trimmed,
                    "country_code": str(addr.get("country_code") or "").lower(),
                }
            }
    except Exception:
        pass

    try:
        qs = urllib.parse.urlencode({"q": trimmed, "limit": 1})
        photon = _fetch_json(f"https://photon.komoot.io/api/?{qs}", timeout=5.5)
        feats = photon.get("features") if isinstance(photon, dict) else None
        if feats:
            coords = feats[0].get("geometry", {}).get("coordinates", [])
            props = feats[0].get("properties", {})
            if len(coords) >= 2:
                label = ", ".join(p for p in (props.get("name"), props.get("city") or props.get("county"), props.get("state"), props.get("country")) if p)
                return {
                    "data": {
                        "lat": float(coords[1]),
                        "lon": float(coords[0]),
                        "display_name": label or trimmed,
                        "city": props.get("city") or props.get("name") or trimmed,
                        "country_code": str(props.get("countrycode") or "").lower(),
                    }
                }
    except Exception:
        pass

    return {"error": f'Unable to locate "{trimmed}". Try a nearby city name, postal code, or use current location.', "status": 404}


def _query_givefood_uk(lat: float, lon: float, country_code: str, radius_km: float) -> tuple[dict, list[dict]]:
    in_uk = country_code == "gb" or (not country_code and 49.8 <= lat <= 60.9 and -8.6 <= lon <= 1.8)
    if not in_uk:
        return ({"id": "givefood_uk", "name": "GiveFood UK Directory", "status": "skipped", "reason": "UK-only regional directory"}, [])
    try:
        data = _fetch_json(f"https://www.givefood.org.uk/api/2/foodbanks/search/?lat_lng={lat},{lon}", timeout=5.5)
        if not isinstance(data, list):
            raise ValueError("Unexpected response")
        items: list[dict] = []
        for fb in data:
            if fb.get("closed"):
                continue
            lat_lng = str(fb.get("lat_lng") or "").split(",")
            if len(lat_lng) != 2:
                continue
            fb_lat, fb_lon = float(lat_lng[0]), float(lat_lng[1])
            dist_km = round(float(fb["distance_m"]) / 1000.0, 2) if fb.get("distance_m") is not None else haversine_km(lat, lon, fb_lat, fb_lon)
            if dist_km > radius_km:
                continue
            needs_text = str((fb.get("needs") or {}).get("needs") or "").strip()
            matched = _match_food_categories(needs_text)
            accepted = matched or ["Bakery", "Dairy", "Fruits", "Vegetables"]
            clean_addr = re.sub(r"\s+", " ", re.sub(r"\r?\n+", ", ", str(fb.get("address") or ""))).strip()
            charity = fb.get("charity") or {}
            urls = fb.get("urls") or {}
            items.append({
                "id": f"givefood:{fb.get('slug') or fb.get('id')}",
                "source": "givefood_uk",
                "source_label": "GiveFood UK",
                "verified_source": True,
                "name": fb.get("full_name") or f"{fb.get('name')} Foodbank",
                "organization_type": "Food Bank",
                "operator": fb.get("network"),
                "logo_url": None,
                "address": clean_addr or fb.get("postcode") or "",
                "city": fb.get("name") or "",
                "country_code": "gb",
                "latitude": fb_lat,
                "longitude": fb_lon,
                "distance_km": dist_km,
                "accepted_food_types": accepted,
                "accepted_food_verified": bool(matched),
                "accepted_food_note": (
                    f"Current listed needs: {', '.join(needs_text.splitlines()[:4])[:180]}"
                    if needs_text
                    else "Registered food bank — confirm perishable/cold-chain acceptance before dispatch."
                ),
                "phone": _sanitize_phone(fb.get("phone") or fb.get("secondary_phone")),
                "email": _sanitize_email(fb.get("email")),
                "website": _sanitize_url(urls.get("homepage") or urls.get("html")),
                "social_links": [],
                "registry_url": _sanitize_url(charity.get("register_url")),
                "registry_label": f"UK Charity #{charity['registration_id']}" if charity.get("registration_id") else None,
                "opening_hours": None,
                "availability_note": "Check homepage or call to confirm active drop-off hours",
                "supports_pickup": False,
                "pickup_verified": False,
                "pickup_note": "Pickup availability is not listed in GiveFood; contact directly to arrange drop-off or collection.",
            })
        return ({"id": "givefood_uk", "name": "GiveFood UK Directory", "status": "ok", "count": len(items)}, items)
    except Exception as exc:
        return ({"id": "givefood_uk", "name": "GiveFood UK Directory", "status": "error", "error": str(exc)}, [])


def _query_photon_osm(lat: float, lon: float, radius_km: float) -> tuple[dict, list[dict]]:
    delta_lat = max(0.08, radius_km / 111.0)
    cos_lat = max(0.2, math.cos(math.radians(lat)))
    delta_lon = max(0.08, radius_km / (111.0 * cos_lat))
    bbox = f"{lon - delta_lon},{lat - delta_lat},{lon + delta_lon},{lat + delta_lat}"

    terms = ["food bank", "soup kitchen", "food pantry", "food sharing", "tafel"]
    candidates: dict[str, dict] = {}
    any_ok = False

    def _fetch_term(term: str):
        qs = urllib.parse.urlencode({"q": term, "lat": lat, "lon": lon, "bbox": bbox, "limit": 8})
        return _fetch_json(f"https://photon.komoot.io/api/?{qs}", timeout=4.5)

    with ThreadPoolExecutor(max_workers=5) as pool:
        results = list(pool.map(lambda t: _safe_call(_fetch_term, t), terms))

    for res in results:
        if not isinstance(res, dict):
            continue
        any_ok = True
        for feat in res.get("features") or []:
            p = feat.get("properties") or {}
            coords = (feat.get("geometry") or {}).get("coordinates") or []
            if not p.get("name") or len(coords) < 2:
                continue
            relevant = (p.get("osm_key") == "amenity" and p.get("osm_value") in ("social_facility", "food_sharing")) or (
                p.get("osm_key") == "office" and p.get("osm_value") in ("ngo", "charity")
            )
            if not relevant:
                continue
            prefix = str(p.get("osm_type") or "").upper()
            oid = f"{prefix}{p.get('osm_id')}" if p.get("osm_id") else None
            if oid and oid not in candidates:
                candidates[oid] = {
                    "osm_id": oid,
                    "osm_type": "way" if prefix == "W" else "relation" if prefix == "R" else "node",
                    "raw_osm_id": p.get("osm_id"),
                    "name": p.get("name"),
                    "osm_key": p.get("osm_key"),
                    "osm_value": p.get("osm_value"),
                    "lat": float(coords[1]),
                    "lon": float(coords[0]),
                    "address": ", ".join(str(x) for x in (p.get("street"), p.get("housenumber"), p.get("district"), p.get("city") or p.get("county"), p.get("state"), p.get("postcode")) if x),
                    "city": p.get("city") or p.get("county") or "",
                    "country_code": str(p.get("countrycode") or "").lower(),
                }

    if any_ok and len(candidates) < 3:
        for extra_term in ("food rescue", "ngo", "charity"):
            res = _safe_call(_fetch_term, extra_term)
            if not isinstance(res, dict):
                continue
            any_ok = True
            for feat in res.get("features") or []:
                p = feat.get("properties") or {}
                coords = (feat.get("geometry") or {}).get("coordinates") or []
                if not p.get("name") or len(coords) < 2:
                    continue
                relevant = (p.get("osm_key") == "amenity" and p.get("osm_value") in ("social_facility", "food_sharing")) or (
                    p.get("osm_key") == "office" and p.get("osm_value") in ("ngo", "charity")
                )
                if not relevant:
                    continue
                prefix = str(p.get("osm_type") or "").upper()
                oid = f"{prefix}{p.get('osm_id')}" if p.get("osm_id") else None
                if oid and oid not in candidates:
                    candidates[oid] = {
                        "osm_id": oid,
                        "osm_type": "way" if prefix == "W" else "relation" if prefix == "R" else "node",
                        "raw_osm_id": p.get("osm_id"),
                        "name": p.get("name"),
                        "osm_key": p.get("osm_key"),
                        "osm_value": p.get("osm_value"),
                        "lat": float(coords[1]),
                        "lon": float(coords[0]),
                        "address": ", ".join(str(x) for x in (p.get("street"), p.get("housenumber"), p.get("district"), p.get("city") or p.get("county"), p.get("state"), p.get("postcode")) if x),
                        "city": p.get("city") or p.get("county") or "",
                        "country_code": str(p.get("countrycode") or "").lower(),
                    }

    if not any_ok and not candidates:
        return ({"id": "osm_photon", "name": "OpenStreetMap Directory Search", "status": "error", "error": "Search unavailable"}, [])

    cand_list = list(candidates.values())[:20]
    enriched: dict[str, dict] = {}
    if cand_list:
        try:
            lqs = urllib.parse.urlencode({
                "osm_ids": ",".join(c["osm_id"] for c in cand_list),
                "format": "jsonv2",
                "extratags": 1,
                "addressdetails": 1,
            })
            lres = _fetch_json(f"https://nominatim.openstreetmap.org/lookup?{lqs}", timeout=5.5)
            if isinstance(lres, list):
                for row in lres:
                    prefix = "W" if row.get("osm_type") == "way" else "R" if row.get("osm_type") == "relation" else "N"
                    enriched[f"{prefix}{row.get('osm_id')}"] = row
        except Exception:
            pass

    items: list[dict] = []
    for c in cand_list:
        rich = enriched.get(c["osm_id"]) or {}
        tags = dict(rich.get("extratags") or {})
        if c["osm_key"] == "amenity":
            tags.setdefault("amenity", c["osm_value"])
        if c["osm_key"] == "office":
            tags.setdefault("office", c["osm_value"])
        org_type = _detect_osm_org_type(tags, c["osm_value"])
        acceptance = _classify_osm_acceptance(tags, org_type)
        supports_pickup = _detect_osm_pickup(tags)
        o_lat = float(rich.get("lat") or c["lat"])
        o_lon = float(rich.get("lon") or c["lon"])
        rich_addr = rich.get("address") if isinstance(rich.get("address"), dict) else None
        address = _format_osm_address(tags, rich_addr, rich.get("display_name") or c["address"])

        items.append({
            "id": f"osm:{c['osm_type']}:{c['raw_osm_id']}",
            "source": "openstreetmap",
            "source_label": "OpenStreetMap",
            "verified_source": True,
            "name": rich.get("name") or c["name"],
            "organization_type": org_type,
            "operator": tags.get("operator"),
            "logo_url": None,
            "address": address or c["city"] or "Verified OpenStreetMap location",
            "city": (rich_addr or {}).get("city") or (rich_addr or {}).get("town") or c["city"] or "",
            "country_code": (rich_addr or {}).get("country_code") or c["country_code"] or None,
            "latitude": o_lat,
            "longitude": o_lon,
            "distance_km": haversine_km(lat, lon, o_lat, o_lon),
            **acceptance,
            "phone": _sanitize_phone(tags.get("phone") or tags.get("contact:phone") or tags.get("phone:mobile")),
            "email": _sanitize_email(tags.get("email") or tags.get("contact:email")),
            "website": _sanitize_url(tags.get("website") or tags.get("contact:website") or tags.get("url")),
            "social_links": _extract_social_links(tags),
            "registry_url": f"https://www.openstreetmap.org/{c['osm_type']}/{c['raw_osm_id']}",
            "registry_label": "OpenStreetMap Record",
            "opening_hours": tags.get("opening_hours"),
            "availability_note": None if tags.get("opening_hours") else "Operating hours not mapped in OpenStreetMap",
            "supports_pickup": supports_pickup,
            "pickup_verified": supports_pickup,
            "pickup_note": (
                "Food pickup indicated in OpenStreetMap tags; confirm vehicle & time window directly."
                if supports_pickup
                else "Pickup support is not verified in OpenStreetMap."
            ),
        })
    return ({"id": "osm_photon", "name": "OpenStreetMap Directory Search", "status": "ok", "count": len(items)}, items)


def _query_nominatim_viewbox(lat: float, lon: float, radius_km: float) -> tuple[dict, list[dict]]:
    delta_lat = max(0.12, radius_km / 111.0)
    cos_lat = max(0.2, math.cos(math.radians(lat)))
    delta_lon = max(0.12, radius_km / (111.0 * cos_lat))
    viewbox = f"{lon - delta_lon},{lat + delta_lat},{lon + delta_lon},{lat - delta_lat}"

    items: list[dict] = []
    seen_ids: set[str] = set()
    for term in ("food bank", "food pantry", "soup kitchen", "ngo"):
        if term == "ngo" and len(items) >= 3:
            break
        try:
            qs = urllib.parse.urlencode({
                "q": term,
                "format": "jsonv2",
                "extratags": 1,
                "addressdetails": 1,
                "viewbox": viewbox,
                "bounded": 1,
                "limit": 10,
            })
            res = _fetch_json(f"https://nominatim.openstreetmap.org/search?{qs}", timeout=4.0)
            if not isinstance(res, list):
                continue
            for r in res:
                cat, typ = r.get("category"), r.get("type")
                extra = r.get("extratags") or {}
                sf = str(extra.get("social_facility") or "").lower()
                is_rel = (
                    (cat == "amenity" and typ in ("social_facility", "food_sharing"))
                    or (cat == "office" and typ in ("ngo", "charity"))
                    or sf in ("food_bank", "soup_kitchen", "food_sharing")
                )
                if not is_rel or not r.get("name"):
                    continue
                osm_key = f"{r.get('osm_type')}:{r.get('osm_id')}"
                if osm_key in seen_ids:
                    continue
                seen_ids.add(osm_key)
                tags = dict(extra)
                if cat == "amenity":
                    tags.setdefault("amenity", typ)
                if cat == "office":
                    tags.setdefault("office", typ)
                org_type = _detect_osm_org_type(tags, typ)
                acceptance = _classify_osm_acceptance(tags, org_type)
                supports_pickup = _detect_osm_pickup(tags)
                o_lat, o_lon = float(r["lat"]), float(r["lon"])
                addr_obj = r.get("address") if isinstance(r.get("address"), dict) else {}
                items.append({
                    "id": f"osm:{r.get('osm_type')}:{r.get('osm_id')}",
                    "source": "openstreetmap",
                    "source_label": "OpenStreetMap",
                    "verified_source": True,
                    "name": r["name"],
                    "organization_type": org_type,
                    "operator": tags.get("operator"),
                    "logo_url": None,
                    "address": _format_osm_address(tags, addr_obj, r.get("display_name") or "") or r.get("display_name") or "",
                    "city": addr_obj.get("city") or addr_obj.get("town") or addr_obj.get("state") or "",
                    "country_code": str(addr_obj.get("country_code") or "").lower() or None,
                    "latitude": o_lat,
                    "longitude": o_lon,
                    "distance_km": haversine_km(lat, lon, o_lat, o_lon),
                    **acceptance,
                    "phone": _sanitize_phone(tags.get("phone") or tags.get("contact:phone") or tags.get("phone:mobile")),
                    "email": _sanitize_email(tags.get("email") or tags.get("contact:email")),
                    "website": _sanitize_url(tags.get("website") or tags.get("contact:website") or tags.get("url")),
                    "social_links": _extract_social_links(tags),
                    "registry_url": f"https://www.openstreetmap.org/{r.get('osm_type')}/{r.get('osm_id')}",
                    "registry_label": "OpenStreetMap Record",
                    "opening_hours": tags.get("opening_hours"),
                    "availability_note": None if tags.get("opening_hours") else "Operating hours not mapped in OpenStreetMap",
                    "supports_pickup": supports_pickup,
                    "pickup_verified": supports_pickup,
                    "pickup_note": (
                        "Food pickup indicated in OpenStreetMap tags; confirm vehicle & time window directly."
                        if supports_pickup
                        else "Pickup support is not verified in OpenStreetMap."
                    ),
                })
        except Exception:
            pass
        if len(items) >= 8:
            break
    return ({"id": "osm_nominatim", "name": "OpenStreetMap Nominatim", "status": "ok", "count": len(items)}, items)


def _safe_call(fn, *args):
    try:
        return fn(*args)
    except Exception:
        return None


def _query_google_places(lat: float, lon: float, radius_km: float) -> tuple[dict, list[dict]]:
    api_key = os.getenv("GOOGLE_PLACES_API_KEY")
    if not api_key:
        return (
            {
                "id": "google_places",
                "name": "Google Places Directory",
                "status": "unconfigured",
                "configured": False,
                "note": "Set GOOGLE_PLACES_API_KEY to enable Google Places NGO lookup.",
            },
            [],
        )
    try:
        body = json.dumps({
            "textQuery": "food bank OR food rescue NGO OR soup kitchen",
            "maxResultCount": 15,
            "locationBias": {
                "circle": {
                    "center": {"latitude": lat, "longitude": lon},
                    "radius": min(50000, int(radius_km * 1000)),
                }
            },
        }).encode("utf-8")
        data = _fetch_json(
            "https://places.googleapis.com/v1/places:searchText",
            method="POST",
            headers={
                "Content-Type": "application/json",
                "X-Goog-Api-Key": api_key,
                "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.businessStatus",
            },
            data=body,
            timeout=5.5,
        )
        items: list[dict] = []
        for pl in (data.get("places") if isinstance(data, dict) else []) or []:
            if pl.get("businessStatus") and pl.get("businessStatus") != "OPERATIONAL":
                continue
            loc = pl.get("location") or {}
            p_lat, p_lon = loc.get("latitude"), loc.get("longitude")
            if p_lat is None or p_lon is None:
                continue
            hours = (pl.get("regularOpeningHours") or {}).get("weekdayDescriptions") or []
            items.append({
                "id": f"google:{pl.get('id')}",
                "source": "google_places",
                "source_label": "Google Places",
                "verified_source": True,
                "name": (pl.get("displayName") or {}).get("text") or "Food Relief Organization",
                "organization_type": "Food Rescue / NGO",
                "operator": None,
                "logo_url": None,
                "address": pl.get("formattedAddress") or "",
                "city": "",
                "country_code": None,
                "latitude": float(p_lat),
                "longitude": float(p_lon),
                "distance_km": haversine_km(lat, lon, float(p_lat), float(p_lon)),
                "accepted_food_types": ["Prepared Food", "Bakery", "Fruits", "Vegetables"],
                "accepted_food_verified": False,
                "accepted_food_note": "Directory match — confirm accepted food categories directly.",
                "phone": _sanitize_phone(pl.get("internationalPhoneNumber") or pl.get("nationalPhoneNumber")),
                "email": None,
                "website": _sanitize_url(pl.get("websiteUri")),
                "social_links": [],
                "registry_url": None,
                "registry_label": "Google Places Verified Listing",
                "opening_hours": " · ".join(hours[:3]) if hours else None,
                "availability_note": None,
                "supports_pickup": False,
                "pickup_verified": False,
                "pickup_note": "Pickup availability is not listed; call or check website to arrange collection.",
            })
        return ({"id": "google_places", "name": "Google Places Directory", "status": "ok", "configured": True, "count": len(items)}, items)
    except Exception as exc:
        return ({"id": "google_places", "name": "Google Places Directory", "status": "error", "configured": True, "error": str(exc)}, [])


def discover_ngos(
    *,
    location: str = "",
    lat: float | None = None,
    lon: float | None = None,
    radius_km: float = 25.0,
    query: str = "",
    food_category: str = "All",
) -> dict:
    clamped_radius = min(100.0, max(2.0, float(radius_km or 25.0)))
    loc_res = resolve_search_location(location=location, lat=lat, lon=lon)
    if "error" in loc_res:
        return {"status": loc_res.get("status", 422), "error": loc_res["error"]}

    center = loc_res["data"]
    with ThreadPoolExecutor(max_workers=3) as pool:
        f_gf = pool.submit(_query_givefood_uk, center["lat"], center["lon"], center["country_code"], clamped_radius)
        f_osm = pool.submit(_query_photon_osm, center["lat"], center["lon"], clamped_radius)
        f_gp = pool.submit(_query_google_places, center["lat"], center["lon"], clamped_radius)
        p_gf, i_gf = f_gf.result()
        p_osm, i_osm = f_osm.result()
        p_gp, i_gp = f_gp.result()

    custom_url = os.getenv("NGO_DIRECTORY_API_URL")
    p_custom = {
        "id": "custom_ngo_directory",
        "name": "External NGO Directory Adapter",
        "status": "unconfigured",
        "configured": bool(custom_url),
        "note": "Set NGO_DIRECTORY_API_URL to connect a regional verified NGO feed.",
    }
    providers = [p_gf, p_osm, p_gp, p_custom]
    combined = i_gf + i_osm + i_gp
    if len(combined) < 4:
        p_nom, i_nom = _query_nominatim_viewbox(center["lat"], center["lon"], clamped_radius)
        providers.append(p_nom)
        combined.extend(i_nom)

    deduped: list[dict] = []
    for item in combined:
        if item["distance_km"] is not None and item["distance_km"] > clamped_radius:
            continue
        norm_name = _normalize_text(item["name"])
        matched_idx = None
        for idx, existing in enumerate(deduped):
            ex_name = _normalize_text(existing["name"])
            if existing["id"] == item["id"] or (
                len(norm_name) > 6 and (norm_name in ex_name or ex_name in norm_name)
                and haversine_km(existing["latitude"], existing["longitude"], item["latitude"], item["longitude"]) <= 0.6
            ):
                matched_idx = idx
                break
        if matched_idx is not None:
            ex = deduped[matched_idx]
            ex["phone"] = ex["phone"] or item["phone"]
            ex["email"] = ex["email"] or item["email"]
            ex["website"] = ex["website"] or item["website"]
            ex["opening_hours"] = ex["opening_hours"] or item["opening_hours"]
            ex["accepted_food_types"] = list(dict.fromkeys(ex["accepted_food_types"] + item["accepted_food_types"]))
            ex["supports_pickup"] = ex["supports_pickup"] or item["supports_pickup"]
        else:
            deduped.append(item)

    for org in deduped:
        hay = f"{org['name']} {org['organization_type']} {org.get('accepted_food_note') or ''}"
        org["food_relevant"] = org["organization_type"] in ("Food Bank", "Soup Kitchen", "Community Food Sharing") or bool(
            FOOD_RELEVANT_RE.search(hay)
        )
        org["contact_completeness"] = sum(bool(org.get(k)) for k in ("phone", "email", "website", "opening_hours"))

    deduped.sort(key=lambda o: (not o["food_relevant"], o["distance_km"] or 9999.0, -o["contact_completeness"]))

    q_norm = _normalize_text(query)
    cat_filter = food_category if food_category in FOOD_CATEGORIES else None
    filtered = [
        o
        for o in deduped
        if (not q_norm or q_norm in _normalize_text(f"{o['name']} {o['address']} {o['city']} {o['organization_type']}"))
        and (not cat_filter or cat_filter in o.get("accepted_food_types", []))
    ]

    healthy = sum(1 for p in providers if p.get("status") == "ok")
    errored = sum(1 for p in providers if p.get("status") in ("error", "unavailable"))

    return {
        "status": 200,
        "data": {
            "search_center": {
                "lat": round(center["lat"], 5),
                "lon": round(center["lon"], 5),
                "display_name": center["display_name"],
                "city": center["city"],
                "country_code": center["country_code"],
                "radius_km": clamped_radius,
            },
            "total_before_filters": len(deduped),
            "total_results": len(filtered),
            "organizations": filtered,
            "providers": providers,
            "directory_degraded": healthy == 0 and errored > 0,
            "cached": False,
        },
    }


def get_ngo_provider_capabilities() -> dict:
    return {
        "providers": [
            {
                "id": "openstreetmap",
                "name": "OpenStreetMap (Photon + Nominatim)",
                "configured": True,
                "scope": "Global food banks, soup kitchens, community food sharing & NGO offices",
            },
            {
                "id": "givefood_uk",
                "name": "GiveFood UK Directory",
                "configured": True,
                "scope": "Verified UK food banks & current item needs",
            },
            {
                "id": "google_places",
                "name": "Google Places API",
                "configured": bool(os.getenv("GOOGLE_PLACES_API_KEY")),
                "scope": "Optional directory enrichment (requires GOOGLE_PLACES_API_KEY)",
            },
            {
                "id": "custom_ngo_directory",
                "name": "Custom Regional NGO Directory Adapter",
                "configured": bool(os.getenv("NGO_DIRECTORY_API_URL")),
                "scope": "Optional integration feed (requires NGO_DIRECTORY_API_URL)",
            },
        ]
    }
