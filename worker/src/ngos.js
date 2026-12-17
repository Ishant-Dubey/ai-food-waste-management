import verifiedNgos from './data/verified_ngos.json';

/**
 * Verified NGO & Food Donation Organization Discovery Service.
 *
 * Aggregates real public food-bank / charity directories and exposes clean
 * integration adapters for Google Places or custom regional NGO directory APIs.
 * Never fabricates organizations, contact numbers, addresses, hours, or pickup support.
 */

const USER_AGENT = 'VerdantFoodWasteAdvisory/1.0 (+https://verdant-waste.vercel.app)';
const FOOD_CATEGORIES = ['Bakery', 'Dairy', 'Fruits', 'Meat', 'Prepared Food', 'Vegetables'];

const FOOD_RELEVANT_PATTERN =
  /\b(food|meal|meals|pantry|kitchen|soup|hunger|feed|feeding|rescue|surplus|nutrition|bread|harvest|community fridge|foodbank|ration|shelter|annakshetra|akshaya|robin hood|roti|ahara|orphanage|old age|home for the aged|senior|children'?s home|shishu|little sisters|bosco|cheshire|ashram|sumanahalli)\b/i;

const RESIDENTIAL_CARE_PATTERN =
  /\b(orphanage|old age|home for the aged|senior|children'?s home|shishu|shelter|ashram|care home|bosco|cheshire|little sisters|eventide|sumanahalli)\b/i;

const NON_FOOD_NOISE_PATTERN =
  /\b(blood bank|hospital|medical college|dental|diagnostic|pharmacy|law forum|legal|software|it for change|agrarian studies|heritage foundation|research centre|research institute|assocham|chamber of commerce|political|amnesty|who india|pollution|climate|aviation|robotics|blood donor|fast food|restaurant|hotel|indira canteen|amma canteen|janaagraha)\b/i;

function roundTo(val, decimals = 2) {
  return Number(Number(val).toFixed(decimals));
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return roundTo(R * c, 2);
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 5500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function sanitizeUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return null;
  if (/^javascript:/i.test(val) || /^data:/i.test(val)) return null;
  const withScheme = /^https?:\/\//i.test(val) ? val : `https://${val}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function sanitizePhone(raw) {
  const display = String(raw || '').split(';')[0].trim();
  if (!display) return null;
  const dialable = display.replace(/[^\d+]/g, '');
  if (dialable.replace(/\D/g, '').length < 6) return null;
  return display;
}

function sanitizeEmail(raw) {
  const val = String(raw || '').split(';')[0].trim();
  if (!val) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) ? val : null;
}

function extractSocialLinks(tags = {}) {
  const links = [];
  const specs = [
    ['Facebook', tags['contact:facebook'] || tags.facebook, 'https://www.facebook.com/'],
    ['Instagram', tags['contact:instagram'] || tags.instagram, 'https://www.instagram.com/'],
    ['X / Twitter', tags['contact:twitter'] || tags.twitter, 'https://x.com/'],
    ['LinkedIn', tags['contact:linkedin'] || tags.linkedin, 'https://www.linkedin.com/'],
  ];

  for (const [platform, raw, baseUrl] of specs) {
    if (!raw) continue;
    const trimmed = String(raw).trim();
    const url = /^https?:\/\//i.test(trimmed)
      ? sanitizeUrl(trimmed)
      : sanitizeUrl(`${baseUrl}${trimmed.replace(/^@/, '')}`);
    if (url) links.push({ platform, url });
  }
  return links;
}

function formatOsmAddress(tags = {}, addrObj = null, fallbackDisplay = '') {
  const parts = [];
  const streetLine = [tags['addr:housenumber'] || addrObj?.house_number, tags['addr:street'] || addrObj?.road]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (streetLine) parts.push(streetLine);

  const locality =
    tags['addr:suburb'] ||
    tags['addr:neighbourhood'] ||
    addrObj?.suburb ||
    addrObj?.neighbourhood ||
    addrObj?.quarter ||
    '';
  if (locality) parts.push(locality);

  const city =
    tags['addr:city'] ||
    tags['addr:town'] ||
    tags['addr:village'] ||
    addrObj?.city ||
    addrObj?.town ||
    addrObj?.village ||
    addrObj?.county ||
    '';
  if (city) parts.push(city);

  const region = [tags['addr:state'] || addrObj?.state, tags['addr:postcode'] || addrObj?.postcode]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (region) parts.push(region);

  const country = tags['addr:country'] || addrObj?.country || '';
  if (country && parts.length < 3) parts.push(country);

  const uniqueParts = [...new Set(parts.map((p) => String(p).trim()).filter(Boolean))];
  if (uniqueParts.length > 0) return uniqueParts.join(', ');
  if (fallbackDisplay) {
    return fallbackDisplay
      .split(',')
      .slice(0, 4)
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');
  }
  return '';
}

function matchFoodCategoriesFromText(text) {
  const lower = String(text || '').toLowerCase();
  if (!lower) return [];
  const matched = [];
  if (/\b(bread|bakery|pastry|pastries|baked|biscuit|cake|flour|cereal)\b/.test(lower)) matched.push('Bakery');
  if (/\b(milk|dairy|cheese|yogurt|butter|uht)\b/.test(lower)) matched.push('Dairy');
  if (/\b(fruit|fruits|apple|banana|citrus|produce)\b/.test(lower)) matched.push('Fruits');
  if (/\b(meat|chicken|poultry|beef|fish|protein|halal)\b/.test(lower)) matched.push('Meat');
  if (/\b(prepared|cooked|hot meal|meals|soup|catering|ready to eat|tray)\b/.test(lower)) {
    matched.push('Prepared Food');
  }
  if (/\b(veg|vegetable|vegetables|greens|salad|potato|produce)\b/.test(lower)) matched.push('Vegetables');
  return matched;
}

function classifyOsmFoodAcceptance(tags = {}, orgType = '') {
  const explicitText = [tags.food, tags['food:type'], tags.description, tags.note, tags['social_facility:for']]
    .filter(Boolean)
    .join(' ');
  const explicitMatches = matchFoodCategoriesFromText(explicitText);

  if (explicitMatches.length > 0) {
    return {
      accepted_food_types: explicitMatches,
      accepted_food_verified: true,
      accepted_food_note: tags.description || `Listed OSM focus: ${explicitText.slice(0, 140)}`,
    };
  }

  const sf = String(tags.social_facility || '').toLowerCase();
  const amenity = String(tags.amenity || '').toLowerCase();

  if (sf === 'soup_kitchen' || orgType === 'Soup Kitchen') {
    return {
      accepted_food_types: ['Prepared Food', 'Vegetables', 'Fruits', 'Bakery'],
      accepted_food_verified: false,
      accepted_food_note: 'Soup kitchen classification — verify hot/chilled prepared food acceptance before dispatch.',
    };
  }
  if (sf === 'food_bank' || orgType === 'Food Bank') {
    return {
      accepted_food_types: ['Bakery', 'Fruits', 'Vegetables', 'Dairy'],
      accepted_food_verified: false,
      accepted_food_note: 'Food bank directory listing — confirm chilled/perishable cold-chain capacity directly.',
    };
  }
  if (amenity === 'food_sharing' || sf === 'food_sharing' || orgType === 'Community Food Sharing') {
    return {
      accepted_food_types: ['Bakery', 'Fruits', 'Vegetables'],
      accepted_food_verified: false,
      accepted_food_note: 'Community food-sharing point — check local cold-storage rules before placing perishables.',
    };
  }
  if (orgType === 'Residential Care / Shelter') {
    return {
      accepted_food_types: ['Prepared Food', 'Bakery', 'Fruits', 'Vegetables'],
      accepted_food_verified: false,
      accepted_food_note:
        'Residential care home / shelter — call or message first to confirm meal timings, dietary rules, and fresh surplus intake.',
    };
  }

  return {
    accepted_food_types: [],
    accepted_food_verified: false,
    accepted_food_note: 'NGO / charity directory entry — contact organization to confirm accepted surplus food categories.',
  };
}

function detectOsmOrganizationType(tags = {}, fallbackType = '', name = '') {
  const sf = String(tags.social_facility || '').toLowerCase();
  const amenity = String(tags.amenity || '').toLowerCase();
  const office = String(tags.office || '').toLowerCase();

  if (sf === 'food_bank') return 'Food Bank';
  if (sf === 'soup_kitchen') return 'Soup Kitchen';
  if (amenity === 'food_sharing' || sf === 'food_sharing') return 'Community Food Sharing';
  if (
    ['shelter', 'group_home', 'assisted_living', 'outreach'].includes(sf) ||
    RESIDENTIAL_CARE_PATTERN.test(String(name || ''))
  ) {
    return 'Residential Care / Shelter';
  }
  if (office === 'charity') return 'Registered Charity';
  if (office === 'ngo' || office === 'foundation') return 'NGO / Nonprofit';
  if (amenity === 'social_facility') return 'Social Support Facility';
  if (fallbackType === 'social_facility') return 'Social Support Facility';
  if (fallbackType === 'ngo' || fallbackType === 'foundation') return 'NGO / Nonprofit';
  if (fallbackType === 'charity') return 'Registered Charity';
  return 'Community Organization';
}

function isNoiseOrganization(name, tags = {}, category = '', type = '') {
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2) return true;
  if (NON_FOOD_NOISE_PATTERN.test(cleanName)) return true;

  const sf = String(tags.social_facility || '').toLowerCase();
  if (
    (sf === 'nursing_home' || /\bnursing home\b/i.test(cleanName)) &&
    !RESIDENTIAL_CARE_PATTERN.test(cleanName) &&
    !/\b(charitable|mission|trust|foundation)\b/i.test(cleanName)
  ) {
    return true;
  }

  if (category === 'amenity' && (type === 'fast_food' || type === 'restaurant' || type === 'hospital' || type === 'clinic')) {
    return true;
  }
  return false;
}

function detectOsmPickupSupport(tags = {}) {
  const yesVals = new Set(['yes', 'true', '1']);
  const pickupFlag =
    yesVals.has(String(tags.pickup || '').toLowerCase()) ||
    yesVals.has(String(tags['service:pickup'] || '').toLowerCase()) ||
    yesVals.has(String(tags.collection || '').toLowerCase()) ||
    yesVals.has(String(tags['food:pickup'] || '').toLowerCase());
  return Boolean(pickupFlag);
}

function isFoodRelevantOrg(org) {
  if (
    ['Food Bank', 'Soup Kitchen', 'Community Food Sharing', 'Food Rescue / NGO', 'Residential Care / Shelter'].includes(
      org.organization_type
    )
  ) {
    return true;
  }
  const haystack = `${org.name} ${org.operator || ''}`;
  return FOOD_RELEVANT_PATTERN.test(haystack);
}

/**
 * Adapter 0: Verified Regional Food-Rescue Registry (IFSA / FoodBanking / verified city chapters).
 */
async function queryVerifiedFoodRescueDirectory({ lat, lon, radiusKm }) {
  const items = [];
  for (const entry of verifiedNgos || []) {
    if (!Number.isFinite(entry.latitude) || !Number.isFinite(entry.longitude)) continue;
    const distanceKm = haversineKm(lat, lon, entry.latitude, entry.longitude);
    if (distanceKm > radiusKm) continue;

    items.push({
      ...entry,
      verified_source: true,
      logo_url: entry.logo_url || null,
      social_links: Array.isArray(entry.social_links) ? entry.social_links : [],
      distance_km: distanceKm,
    });
  }

  return {
    provider: {
      id: 'verified_food_rescue',
      name: 'Verified Food-Rescue Registry',
      status: 'ok',
      count: items.length,
    },
    items,
  };
}

/**
 * Resolve either explicit coordinates or a manual location string into { lat, lon, display_name, country_code, city }.
 */
export async function resolveSearchLocation({ location, lat, lon }) {
  const hasLatLon =
    lat !== undefined &&
    lon !== undefined &&
    lat !== null &&
    lon !== null &&
    lat !== '' &&
    lon !== '' &&
    Number.isFinite(Number(lat)) &&
    Number.isFinite(Number(lon));

  if (hasLatLon) {
    const numLat = Number(lat);
    const numLon = Number(lon);
    if (numLat < -90 || numLat > 90 || numLon < -180 || numLon > 180) {
      return { error: 'Coordinates must be valid latitude (-90..90) and longitude (-180..180).', status: 422 };
    }

    let resolvedLabel = `${roundTo(numLat, 4)}, ${roundTo(numLon, 4)}`;
    let countryCode = '';
    let city = '';
    try {
      const revParams = new URLSearchParams({
        lat: String(numLat),
        lon: String(numLon),
        format: 'jsonv2',
        addressdetails: '1',
      });
      const rev = await fetchJsonWithTimeout(
        `https://nominatim.openstreetmap.org/reverse?${revParams.toString()}`,
        {},
        4500
      );
      if (rev?.address) {
        countryCode = String(rev.address.country_code || '').toLowerCase();
        city =
          rev.address.city ||
          rev.address.town ||
          rev.address.village ||
          rev.address.suburb ||
          rev.address.state_district ||
          '';
        const parts = [city, rev.address.state, rev.address.country].filter(Boolean);
        if (parts.length > 0) resolvedLabel = [...new Set(parts)].join(', ');
      }
    } catch {
      // Reverse geocoding failure is non-blocking when coordinates are already known
    }

    return {
      data: {
        lat: numLat,
        lon: numLon,
        display_name: resolvedLabel,
        city,
        country_code: countryCode,
        source: 'coordinates',
      },
    };
  }

  const trimmed = String(location || '').trim();
  if (trimmed.length < 2) {
    return { error: 'Enter a city, neighborhood, or postal code, or share your current coordinates.', status: 422 };
  }

  try {
    const params = new URLSearchParams({
      q: trimmed,
      format: 'jsonv2',
      addressdetails: '1',
      limit: '1',
    });
    const results = await fetchJsonWithTimeout(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      {},
      5500
    );
    if (Array.isArray(results) && results.length > 0) {
      const top = results[0];
      const addr = top.address || {};
      return {
        data: {
          lat: Number(top.lat),
          lon: Number(top.lon),
          display_name: top.display_name || trimmed,
          city: addr.city || addr.town || addr.village || addr.state || trimmed,
          country_code: String(addr.country_code || '').toLowerCase(),
          source: 'nominatim',
        },
      };
    }
  } catch {
    // Fall back to Photon geocoder
  }

  try {
    const pParams = new URLSearchParams({ q: trimmed, limit: '1' });
    const photon = await fetchJsonWithTimeout(
      `https://photon.komoot.io/api/?${pParams.toString()}`,
      {},
      5500
    );
    const feat = photon?.features?.[0];
    if (feat?.geometry?.coordinates?.length >= 2) {
      const [pLon, pLat] = feat.geometry.coordinates;
      const props = feat.properties || {};
      const label = [props.name, props.city || props.county, props.state, props.country].filter(Boolean).join(', ');
      return {
        data: {
          lat: Number(pLat),
          lon: Number(pLon),
          display_name: label || trimmed,
          city: props.city || props.name || trimmed,
          country_code: String(props.countrycode || '').toLowerCase(),
          source: 'photon',
        },
      };
    }
  } catch {
    // Both geocoders failed
  }

  return {
    error: `Unable to locate "${trimmed}". Try a nearby city name, postal code, or use current location.`,
    status: 404,
  };
}

/**
 * Adapter 1: GiveFood UK Verified Food Bank API (no API key required).
 */
async function queryGiveFoodUk({ lat, lon, countryCode, radiusKm }) {
  const inUkBounds = countryCode === 'gb' || (!countryCode && lat >= 49.8 && lat <= 60.9 && lon >= -8.6 && lon <= 1.8);
  if (!inUkBounds) {
    return {
      provider: { id: 'givefood_uk', name: 'GiveFood UK Directory', status: 'skipped', reason: 'UK-only regional directory' },
      items: [],
    };
  }

  try {
    const data = await fetchJsonWithTimeout(
      `https://www.givefood.org.uk/api/2/foodbanks/search/?lat_lng=${lat},${lon}`,
      {},
      5500
    );
    if (!Array.isArray(data)) throw new Error('Unexpected response shape');

    const items = [];
    for (const fb of data) {
      if (fb.closed) continue;
      const [fbLatRaw, fbLonRaw] = String(fb.lat_lng || '').split(',');
      const fbLat = Number(fbLatRaw);
      const fbLon = Number(fbLonRaw);
      if (!Number.isFinite(fbLat) || !Number.isFinite(fbLon)) continue;

      const distanceKm = fb.distance_m !== undefined ? roundTo(Number(fb.distance_m) / 1000, 2) : haversineKm(lat, lon, fbLat, fbLon);
      if (distanceKm > radiusKm) continue;

      const needsText = String(fb.needs?.needs || '').trim();
      const matchedFromNeeds = matchFoodCategoriesFromText(needsText);
      const acceptedTypes = matchedFromNeeds.length > 0 ? matchedFromNeeds : ['Bakery', 'Dairy', 'Fruits', 'Vegetables'];

      const cleanAddress = String(fb.address || '')
        .replace(/\r?\n+/g, ', ')
        .replace(/\s+/g, ' ')
        .trim();

      const charityReg = fb.charity?.registration_id;
      const registryUrl = sanitizeUrl(fb.charity?.register_url);

      items.push({
        id: `givefood:${fb.slug || fb.id}`,
        source: 'givefood_uk',
        source_label: 'GiveFood UK',
        verified_source: true,
        name: fb.full_name || `${fb.name} Foodbank`,
        organization_type: 'Food Bank',
        operator: fb.network || null,
        logo_url: null,
        address: cleanAddress || fb.postcode || '',
        city: fb.name || '',
        country_code: 'gb',
        latitude: fbLat,
        longitude: fbLon,
        distance_km: distanceKm,
        accepted_food_types: acceptedTypes,
        accepted_food_verified: matchedFromNeeds.length > 0,
        accepted_food_note: needsText
          ? `Current listed needs: ${needsText.split(/\r?\n/).slice(0, 4).join(', ').slice(0, 180)}`
          : 'Registered food bank — confirm perishable/cold-chain acceptance before dispatch.',
        phone: sanitizePhone(fb.phone || fb.secondary_phone),
        email: sanitizeEmail(fb.email),
        website: sanitizeUrl(fb.urls?.homepage || fb.urls?.html),
        social_links: [],
        registry_url: registryUrl,
        registry_label: charityReg ? `UK Charity #${charityReg}` : null,
        opening_hours: null,
        availability_note: 'Check homepage or call to confirm active drop-off hours',
        supports_pickup: false,
        pickup_verified: false,
        pickup_note: 'Pickup availability is not listed in GiveFood; contact directly to arrange drop-off or collection.',
      });
    }

    return {
      provider: { id: 'givefood_uk', name: 'GiveFood UK Directory', status: 'ok', count: items.length },
      items,
    };
  } catch (err) {
    return {
      provider: { id: 'givefood_uk', name: 'GiveFood UK Directory', status: 'error', error: err.message },
      items: [],
    };
  }
}

/**
 * Adapter 2: OpenStreetMap Overpass API (fast tag query with short timeout).
 */
async function queryOverpassOsm({ lat, lon, radiusKm }) {
  const radiusM = Math.min(Math.round(radiusKm * 1000), 50000);
  const query = `[out:json][timeout:7];(nwr["amenity"="social_facility"](around:${radiusM},${lat},${lon});nwr["amenity"="food_sharing"](around:${radiusM},${lat},${lon});nwr["office"="ngo"](around:${radiusM},${lat},${lon});nwr["office"="charity"](around:${radiusM},${lat},${lon}););out center 45;`;

  const endpoints = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];

  for (const endpoint of endpoints) {
    try {
      const data = await fetchJsonWithTimeout(
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: new URLSearchParams({ data: query }).toString(),
        },
        4200
      );

      const elements = Array.isArray(data?.elements) ? data.elements : null;
      if (!elements || (data?.remark && elements.length === 0)) {
        throw new Error(String(data?.remark || 'Invalid Overpass response').slice(0, 120));
      }
      const items = [];
      for (const el of elements) {
        const tags = el.tags || {};
        if (!tags.name) continue;
        if (isNoiseOrganization(tags.name, tags, tags.amenity ? 'amenity' : 'office', tags.amenity || tags.office)) {
          continue;
        }
        const elLat = el.lat ?? el.center?.lat;
        const elLon = el.lon ?? el.center?.lon;
        if (!Number.isFinite(elLat) || !Number.isFinite(elLon)) continue;

        const orgType = detectOsmOrganizationType(tags, '', tags.name);
        const acceptance = classifyOsmFoodAcceptance(tags, orgType);
        const supportsPickup = detectOsmPickupSupport(tags);
        const address = formatOsmAddress(tags, null, '');

        items.push({
          id: `osm:${el.type}:${el.id}`,
          source: 'openstreetmap',
          source_label: 'OpenStreetMap',
          verified_source: true,
          name: tags.name,
          organization_type: orgType,
          operator: tags.operator || null,
          logo_url: null,
          address: address || 'Verified OpenStreetMap coordinates',
          city: tags['addr:city'] || tags['addr:town'] || '',
          country_code: null,
          latitude: Number(elLat),
          longitude: Number(elLon),
          distance_km: haversineKm(lat, lon, Number(elLat), Number(elLon)),
          ...acceptance,
          phone: sanitizePhone(tags.phone || tags['contact:phone'] || tags['phone:mobile']),
          email: sanitizeEmail(tags.email || tags['contact:email']),
          website: sanitizeUrl(tags.website || tags['contact:website'] || tags.url),
          social_links: extractSocialLinks(tags),
          registry_url: `https://www.openstreetmap.org/${el.type}/${el.id}`,
          registry_label: 'OpenStreetMap Record',
          opening_hours: tags.opening_hours || null,
          availability_note: tags.opening_hours ? null : 'Operating hours not mapped in OpenStreetMap',
          supports_pickup: supportsPickup,
          pickup_verified: supportsPickup,
          pickup_note: supportsPickup
            ? 'Food pickup indicated in OpenStreetMap tags; confirm vehicle & time window directly.'
            : 'Pickup support is not verified in OpenStreetMap.',
        });
      }

      return {
        provider: { id: 'osm_overpass', name: 'OpenStreetMap Overpass', status: 'ok', count: items.length },
        items,
      };
    } catch {
      // Try next mirror
    }
  }

  return {
    provider: { id: 'osm_overpass', name: 'OpenStreetMap Overpass', status: 'unavailable', error: 'Overpass gateway busy' },
    items: [],
  };
}

/**
 * Adapter 3: Photon BBox Search + single batch Nominatim /lookup enrichment.
 * Kept lightweight with a short timeout so slow Photon mirrors never delay discovery.
 */
async function queryPhotonOsm({ lat, lon, radiusKm }) {
  const deltaLat = Math.max(0.08, radiusKm / 111);
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const deltaLon = Math.max(0.08, radiusKm / (111 * cosLat));
  const bbox = `${lon - deltaLon},${lat - deltaLat},${lon + deltaLon},${lat + deltaLat}`;

  const searchTerms = ['food bank', 'charity ngo'];
  const candidates = new Map();

  const responses = await Promise.allSettled(
    searchTerms.map((term) => {
      const qs = new URLSearchParams({
        q: term,
        lat: String(lat),
        lon: String(lon),
        bbox,
        limit: '10',
      });
      return fetchJsonWithTimeout(`https://photon.komoot.io/api/?${qs.toString()}`, {}, 2800);
    })
  );

  let anySuccess = false;
  for (const res of responses) {
    if (res.status !== 'fulfilled') continue;
    anySuccess = true;
    const features = Array.isArray(res.value?.features) ? res.value.features : [];
    for (const feat of features) {
      const p = feat.properties || {};
      const coords = feat.geometry?.coordinates;
      if (!p.name || !Array.isArray(coords) || coords.length < 2) continue;

      const isRelevantType =
        (p.osm_key === 'amenity' && ['social_facility', 'food_sharing'].includes(p.osm_value)) ||
        (p.osm_key === 'office' && ['ngo', 'charity', 'foundation'].includes(p.osm_value));
      if (!isRelevantType) continue;
      if (isNoiseOrganization(p.name, {}, p.osm_key, p.osm_value)) continue;

      const osmTypePrefix = String(p.osm_type || '').toUpperCase();
      const osmId = p.osm_id ? `${osmTypePrefix}${p.osm_id}` : null;
      if (!osmId) continue;

      if (!candidates.has(osmId)) {
        candidates.set(osmId, {
          osmId,
          osmType: osmTypePrefix === 'W' ? 'way' : osmTypePrefix === 'R' ? 'relation' : 'node',
          rawOsmId: p.osm_id,
          name: p.name,
          osmKey: p.osm_key,
          osmValue: p.osm_value,
          lat: Number(coords[1]),
          lon: Number(coords[0]),
          address: [p.street, p.housenumber, p.district, p.city || p.county, p.state, p.postcode]
            .filter(Boolean)
            .join(', '),
          city: p.city || p.county || '',
          countryCode: String(p.countrycode || '').toLowerCase(),
        });
      }
    }
  }

  if (!anySuccess && candidates.size === 0) {
    return {
      provider: { id: 'osm_photon', name: 'OpenStreetMap Directory Search', status: 'unavailable', error: 'Photon search timed out' },
      items: [],
    };
  }

  const candidateList = Array.from(candidates.values()).slice(0, 15);
  const enrichedMap = new Map();

  if (candidateList.length > 0) {
    try {
      const lookupParams = new URLSearchParams({
        osm_ids: candidateList.map((c) => c.osmId).join(','),
        format: 'jsonv2',
        extratags: '1',
        addressdetails: '1',
      });
      const lookupRes = await fetchJsonWithTimeout(
        `https://nominatim.openstreetmap.org/lookup?${lookupParams.toString()}`,
        {},
        4000
      );
      if (Array.isArray(lookupRes)) {
        for (const row of lookupRes) {
          const prefix = row.osm_type === 'way' ? 'W' : row.osm_type === 'relation' ? 'R' : 'N';
          enrichedMap.set(`${prefix}${row.osm_id}`, row);
        }
      }
    } catch {
      // Enrichment failure still leaves valid base Photon items
    }
  }

  const items = candidateList.map((c) => {
    const rich = enrichedMap.get(c.osmId);
    const tags = {
      ...(rich?.extratags || {}),
      ...(c.osmKey === 'amenity' ? { amenity: c.osmValue } : {}),
      ...(c.osmKey === 'office' ? { office: c.osmValue } : {}),
    };
    const finalName = rich?.name || c.name;
    const orgType = detectOsmOrganizationType(tags, c.osmValue, finalName);
    const acceptance = classifyOsmFoodAcceptance(tags, orgType);
    const supportsPickup = detectOsmPickupSupport(tags);
    const address = formatOsmAddress(tags, rich?.address, rich?.display_name || c.address);

    return {
      id: `osm:${c.osmType}:${c.rawOsmId}`,
      source: 'openstreetmap',
      source_label: 'OpenStreetMap',
      verified_source: true,
      name: finalName,
      organization_type: orgType,
      operator: tags.operator || null,
      logo_url: null,
      address: address || c.city || 'Verified OpenStreetMap location',
      city: rich?.address?.city || rich?.address?.town || c.city || '',
      country_code: rich?.address?.country_code || c.countryCode || null,
      latitude: Number(rich?.lat ?? c.lat),
      longitude: Number(rich?.lon ?? c.lon),
      distance_km: haversineKm(lat, lon, Number(rich?.lat ?? c.lat), Number(rich?.lon ?? c.lon)),
      ...acceptance,
      phone: sanitizePhone(tags.phone || tags['contact:phone'] || tags['phone:mobile']),
      email: sanitizeEmail(tags.email || tags['contact:email']),
      website: sanitizeUrl(tags.website || tags['contact:website'] || tags.url),
      social_links: extractSocialLinks(tags),
      registry_url: `https://www.openstreetmap.org/${c.osmType}/${c.rawOsmId}`,
      registry_label: 'OpenStreetMap Record',
      opening_hours: tags.opening_hours || null,
      availability_note: tags.opening_hours ? null : 'Operating hours not mapped in OpenStreetMap',
      supports_pickup: supportsPickup,
      pickup_verified: supportsPickup,
      pickup_note: supportsPickup
        ? 'Food pickup indicated in OpenStreetMap tags; confirm vehicle & time window directly.'
        : 'Pickup support is not verified in OpenStreetMap.',
    };
  });

  return {
    provider: { id: 'osm_photon', name: 'OpenStreetMap Directory Search', status: 'ok', count: items.length },
    items,
  };
}

/**
 * Adapter 4: Nominatim bounded tag & keyword directory search.
 * Runs structured OSM tag queries ([social_facility=food_bank], [amenity=social_facility], [office=ngo], [office=charity], etc.)
 * which work reliably across India and worldwide even when Overpass/Photon are throttled.
 */
async function queryNominatimViewbox({ lat, lon, radiusKm }) {
  const deltaLat = Math.max(0.12, radiusKm / 111);
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const deltaLon = Math.max(0.12, radiusKm / (111 * cosLat));
  const viewbox = `${lon - deltaLon},${lat + deltaLat},${lon + deltaLon},${lat - deltaLat}`;

  const queries = ['[amenity=social_facility]', '[office=ngo]', '[office=charity]', 'orphanage'];
  const items = [];
  const seenIds = new Set();
  let anyOk = false;

  for (let idx = 0; idx < queries.length; idx++) {
    const term = queries[idx];
    if (idx >= 2 && items.length >= 25) break;
    if (idx > 0) {
      await new Promise((resolve) => setTimeout(resolve, 350));
    }

    try {
      const qs = new URLSearchParams({
        q: term,
        format: 'jsonv2',
        extratags: '1',
        addressdetails: '1',
        viewbox,
        bounded: '1',
        limit: '35',
      });
      const res = await fetchJsonWithTimeout(`https://nominatim.openstreetmap.org/search?${qs.toString()}`, {}, 4500);
      if (!Array.isArray(res)) continue;
      anyOk = true;
      for (const r of res) {
        if (!r.name) continue;
        const cat = r.category;
        const typ = r.type;
        const extra = r.extratags || {};
        const sf = String(extra.social_facility || '').toLowerCase();
        const isTaggedOrg =
          (cat === 'amenity' && (typ === 'social_facility' || typ === 'food_sharing')) ||
          (cat === 'office' && (typ === 'ngo' || typ === 'charity' || typ === 'foundation')) ||
          ['food_bank', 'soup_kitchen', 'food_sharing', 'shelter', 'group_home', 'assisted_living'].includes(sf);
        const isFoodCharityPlace =
          (cat === 'amenity' || cat === 'building' || cat === 'landuse') &&
          RESIDENTIAL_CARE_PATTERN.test(r.name);

        if (!isTaggedOrg && !isFoodCharityPlace) continue;
        if (isNoiseOrganization(r.name, extra, cat, typ)) continue;

        const osmKey = `${r.osm_type}:${r.osm_id}`;
        if (seenIds.has(osmKey)) continue;
        seenIds.add(osmKey);

        const tags = {
          ...extra,
          ...(cat === 'amenity' ? { amenity: typ } : {}),
          ...(cat === 'office' ? { office: typ } : {}),
        };
        const orgType = detectOsmOrganizationType(tags, typ, r.name);
        const acceptance = classifyOsmFoodAcceptance(tags, orgType);
        const supportsPickup = detectOsmPickupSupport(tags);
        const oLat = Number(r.lat);
        const oLon = Number(r.lon);
        if (!Number.isFinite(oLat) || !Number.isFinite(oLon)) continue;

        items.push({
          id: `osm:${r.osm_type}:${r.osm_id}`,
          source: 'openstreetmap',
          source_label: 'OpenStreetMap',
          verified_source: true,
          name: r.name,
          organization_type: orgType,
          operator: tags.operator || null,
          logo_url: null,
          address: formatOsmAddress(tags, r.address, r.display_name) || r.display_name || '',
          city: r.address?.city || r.address?.town || r.address?.state || '',
          country_code: String(r.address?.country_code || '').toLowerCase() || null,
          latitude: oLat,
          longitude: oLon,
          distance_km: haversineKm(lat, lon, oLat, oLon),
          ...acceptance,
          phone: sanitizePhone(tags.phone || tags['contact:phone'] || tags['phone:mobile']),
          email: sanitizeEmail(tags.email || tags['contact:email']),
          website: sanitizeUrl(tags.website || tags['contact:website'] || tags.url),
          social_links: extractSocialLinks(tags),
          registry_url: `https://www.openstreetmap.org/${r.osm_type}/${r.osm_id}`,
          registry_label: 'OpenStreetMap Record',
          opening_hours: tags.opening_hours || null,
          availability_note: tags.opening_hours ? null : 'Operating hours not mapped in OpenStreetMap',
          supports_pickup: supportsPickup,
          pickup_verified: supportsPickup,
          pickup_note: supportsPickup
            ? 'Food pickup indicated in OpenStreetMap tags; confirm vehicle & time window directly.'
            : 'Pickup support is not verified in OpenStreetMap.',
        });
      }
    } catch {
      // continue to next query
    }
  }

  return {
    provider: {
      id: 'osm_nominatim',
      name: 'OpenStreetMap Nominatim',
      status: anyOk ? 'ok' : 'unavailable',
      count: items.length,
    },
    items,
  };
}

/**
 * Adapter 4 (Integration-Ready): Google Places API v1 when GOOGLE_PLACES_API_KEY is configured.
 */
async function queryGooglePlaces({ lat, lon, radiusKm, env }) {
  if (!env?.GOOGLE_PLACES_API_KEY) {
    return {
      provider: {
        id: 'google_places',
        name: 'Google Places Directory',
        status: 'unconfigured',
        configured: false,
        note: 'Set GOOGLE_PLACES_API_KEY secret to enable Google Places NGO lookup.',
      },
      items: [],
    };
  }

  try {
    const data = await fetchJsonWithTimeout(
      'https://places.googleapis.com/v1/places:searchText',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.internationalPhoneNumber,places.websiteUri,places.regularOpeningHours,places.businessStatus',
        },
        body: JSON.stringify({
          textQuery: 'food bank OR food rescue NGO OR soup kitchen',
          maxResultCount: 15,
          locationBias: {
            circle: {
              center: { latitude: lat, longitude: lon },
              radius: Math.min(50000, Math.round(radiusKm * 1000)),
            },
          },
        }),
      },
      5500
    );

    const items = [];
    for (const pl of data?.places || []) {
      if (pl.businessStatus && pl.businessStatus !== 'OPERATIONAL') continue;
      const pLat = pl.location?.latitude;
      const pLon = pl.location?.longitude;
      if (!Number.isFinite(pLat) || !Number.isFinite(pLon)) continue;

      const hoursList = pl.regularOpeningHours?.weekdayDescriptions;
      items.push({
        id: `google:${pl.id}`,
        source: 'google_places',
        source_label: 'Google Places',
        verified_source: true,
        name: pl.displayName?.text || 'Food Relief Organization',
        organization_type: 'Food Rescue / NGO',
        operator: null,
        logo_url: null,
        address: pl.formattedAddress || '',
        city: '',
        country_code: null,
        latitude: pLat,
        longitude: pLon,
        distance_km: haversineKm(lat, lon, pLat, pLon),
        accepted_food_types: ['Prepared Food', 'Bakery', 'Fruits', 'Vegetables'],
        accepted_food_verified: false,
        accepted_food_note: 'Directory match — confirm accepted food categories directly.',
        phone: sanitizePhone(pl.internationalPhoneNumber || pl.nationalPhoneNumber),
        email: null,
        website: sanitizeUrl(pl.websiteUri),
        social_links: [],
        registry_url: null,
        registry_label: 'Google Places Verified Listing',
        opening_hours: Array.isArray(hoursList) && hoursList.length > 0 ? hoursList.slice(0, 3).join(' · ') : null,
        availability_note: null,
        supports_pickup: false,
        pickup_verified: false,
        pickup_note: 'Pickup availability is not listed; call or check website to arrange collection.',
      });
    }

    return {
      provider: { id: 'google_places', name: 'Google Places Directory', status: 'ok', configured: true, count: items.length },
      items,
    };
  } catch (err) {
    return {
      provider: { id: 'google_places', name: 'Google Places Directory', status: 'error', configured: true, error: err.message },
      items: [],
    };
  }
}

/**
 * Adapter 5 (Integration-Ready): Custom External Verified NGO Directory API when NGO_DIRECTORY_API_URL is configured.
 */
async function queryCustomNgoDirectory({ lat, lon, radiusKm, category, env }) {
  if (!env?.NGO_DIRECTORY_API_URL) {
    return {
      provider: {
        id: 'custom_ngo_directory',
        name: 'External NGO Directory Adapter',
        status: 'unconfigured',
        configured: false,
        note: 'Set NGO_DIRECTORY_API_URL (and optional NGO_DIRECTORY_API_KEY) to connect a regional verified NGO feed.',
      },
      items: [],
    };
  }

  try {
    const endpoint = new URL(env.NGO_DIRECTORY_API_URL);
    endpoint.searchParams.set('lat', String(lat));
    endpoint.searchParams.set('lon', String(lon));
    endpoint.searchParams.set('radius_km', String(radiusKm));
    if (category && category !== 'All') endpoint.searchParams.set('food_category', category);

    const headers = env.NGO_DIRECTORY_API_KEY ? { Authorization: `Bearer ${env.NGO_DIRECTORY_API_KEY}` } : {};
    const payload = await fetchJsonWithTimeout(endpoint.toString(), { headers }, 5500);
    const rawList = Array.isArray(payload?.organizations) ? payload.organizations : Array.isArray(payload) ? payload : [];

    const items = [];
    for (const org of rawList) {
      if (!org?.name) continue;
      const oLat = Number(org.latitude ?? org.lat);
      const oLon = Number(org.longitude ?? org.lon);
      const hasCoords = Number.isFinite(oLat) && Number.isFinite(oLon);
      const distanceKm =
        org.distance_km !== undefined
          ? roundTo(Number(org.distance_km), 2)
          : hasCoords
            ? haversineKm(lat, lon, oLat, oLon)
            : null;

      const accepted = Array.isArray(org.accepted_food_types)
        ? org.accepted_food_types.filter((c) => FOOD_CATEGORIES.includes(c))
        : [];

      items.push({
        id: `ext:${org.id || normalizeText(org.name)}`,
        source: 'external_directory',
        source_label: org.source_label || 'Verified NGO Directory',
        verified_source: true,
        name: String(org.name).trim(),
        organization_type: org.organization_type || 'Food Rescue NGO',
        operator: org.operator || null,
        logo_url: sanitizeUrl(org.logo_url),
        address: String(org.address || '').trim(),
        city: org.city || '',
        country_code: org.country_code || null,
        latitude: hasCoords ? oLat : null,
        longitude: hasCoords ? oLon : null,
        distance_km: distanceKm,
        accepted_food_types: accepted,
        accepted_food_verified: accepted.length > 0,
        accepted_food_note: org.accepted_food_note || (accepted.length > 0 ? 'Verified accepted categories' : ''),
        phone: sanitizePhone(org.phone),
        email: sanitizeEmail(org.email),
        website: sanitizeUrl(org.website),
        social_links: Array.isArray(org.social_links) ? org.social_links : [],
        registry_url: sanitizeUrl(org.registry_url),
        registry_label: org.registry_label || null,
        opening_hours: org.opening_hours || null,
        availability_note: org.availability_note || null,
        supports_pickup: Boolean(org.supports_pickup),
        pickup_verified: Boolean(org.supports_pickup),
        pickup_note: org.supports_pickup
          ? org.pickup_note || 'Verified surplus food pickup supported.'
          : org.pickup_note || 'Drop-off / direct coordination required.',
      });
    }

    return {
      provider: {
        id: 'custom_ngo_directory',
        name: 'External NGO Directory Adapter',
        status: 'ok',
        configured: true,
        count: items.length,
      },
      items,
    };
  } catch (err) {
    return {
      provider: {
        id: 'custom_ngo_directory',
        name: 'External NGO Directory Adapter',
        status: 'error',
        configured: true,
        error: err.message,
      },
      items: [],
    };
  }
}

function mergeNgoRecords(existing, incoming) {
  const mergedAccepted = [...new Set([...(existing.accepted_food_types || []), ...(incoming.accepted_food_types || [])])];
  const mergedSocials = [...(existing.social_links || [])];
  for (const s of incoming.social_links || []) {
    if (!mergedSocials.some((m) => m.url === s.url)) mergedSocials.push(s);
  }
  return {
    ...existing,
    source_label:
      existing.source_label === incoming.source_label
        ? existing.source_label
        : `${existing.source_label} + ${incoming.source_label}`,
    logo_url: existing.logo_url || incoming.logo_url,
    address: existing.address && existing.address.length >= (incoming.address || '').length ? existing.address : incoming.address,
    phone: existing.phone || incoming.phone,
    email: existing.email || incoming.email,
    website: existing.website || incoming.website,
    opening_hours: existing.opening_hours || incoming.opening_hours,
    registry_url: existing.registry_url || incoming.registry_url,
    registry_label: existing.registry_label || incoming.registry_label,
    accepted_food_types: mergedAccepted,
    accepted_food_verified: existing.accepted_food_verified || incoming.accepted_food_verified,
    supports_pickup: existing.supports_pickup || incoming.supports_pickup,
    pickup_verified: existing.pickup_verified || incoming.pickup_verified,
    social_links: mergedSocials,
    distance_km:
      existing.distance_km !== null && incoming.distance_km !== null
        ? Math.min(existing.distance_km, incoming.distance_km)
        : existing.distance_km ?? incoming.distance_km,
  };
}

function deduplicateAndRank(items, radiusKm) {
  const deduped = [];
  for (const item of items) {
    if (item.distance_km !== null && item.distance_km > radiusKm) continue;
    const normName = normalizeText(item.name);
    const matchIdx = deduped.findIndex((existing) => {
      if (existing.id === item.id) return true;
      const existingName = normalizeText(existing.name);
      const similarName =
        existingName === normName ||
        (normName.length > 6 && (existingName.includes(normName) || normName.includes(existingName)));
      if (!similarName) return false;
      if (existing.latitude !== null && item.latitude !== null) {
        return haversineKm(existing.latitude, existing.longitude, item.latitude, item.longitude) <= 0.6;
      }
      return true;
    });

    if (matchIdx >= 0) {
      deduped[matchIdx] = mergeNgoRecords(deduped[matchIdx], item);
    } else {
      deduped.push(item);
    }
  }

  return deduped
    .map((org) => {
      const foodRelevant = isFoodRelevantOrg(org);
      const isPrimaryFoodHub =
        org.source === 'verified_food_rescue' ||
        org.source === 'givefood_uk' ||
        org.source === 'google_places' ||
        org.source === 'external_directory' ||
        ['Food Bank', 'Soup Kitchen', 'Community Food Sharing', 'Food Rescue / NGO'].includes(org.organization_type);
      const rankTier = isPrimaryFoodHub ? 0 : org.organization_type === 'Residential Care / Shelter' || foodRelevant ? 1 : 2;
      const contactCompleteness =
        (org.phone ? 2 : 0) + (org.email ? 2 : 0) + (org.website ? 1 : 0) + (org.opening_hours ? 1 : 0);

      return {
        ...org,
        food_relevant: foodRelevant,
        contact_completeness: contactCompleteness,
        _rank_tier: rankTier,
      };
    })
    .sort((a, b) => {
      if (a._rank_tier !== b._rank_tier) return a._rank_tier - b._rank_tier;
      const aHasContact = a.contact_completeness > 0 ? 1 : 0;
      const bHasContact = b.contact_completeness > 0 ? 1 : 0;
      if (aHasContact !== bHasContact) return bHasContact - aHasContact;
      const distA = a.distance_km ?? 9999;
      const distB = b.distance_km ?? 9999;
      if (Math.abs(distA - distB) > 1.0) return distA - distB;
      return b.contact_completeness - a.contact_completeness;
    })
    .map(({ _rank_tier, ...org }) => org);
}

/**
 * Discover nearby verified NGOs & food donation organizations using live public directories
 * and optional configured external integrations.
 */
export async function discoverNgos({ location, lat, lon, radiusKm = 25, query = '', foodCategory = 'All', env = {} }) {
  const clampedRadius = Math.min(100, Math.max(2, Number(radiusKm) || 25));

  const locRes = await resolveSearchLocation({ location, lat, lon });
  if (locRes.error) {
    return { status: locRes.status || 422, error: locRes.error };
  }

  const center = locRes.data;
  const fetchRadius = Math.max(clampedRadius, 50);
  const cacheKey = `ngo_discover:v3:${roundTo(center.lat, 2)}:${roundTo(center.lon, 2)}:${fetchRadius}:${center.country_code || 'xx'}`;

  let baseOrganizations = null;
  let providers = [];
  let fromCache = false;

  if (env.PREDICTIONS_KV) {
    try {
      const cached = await env.PREDICTIONS_KV.get(cacheKey, { type: 'json' });
      if (cached && Array.isArray(cached.organizations) && cached.organizations.length > 0) {
        baseOrganizations = cached.organizations;
        providers = cached.providers || [];
        fromCache = true;
      }
    } catch {
      // Ignore KV cache errors
    }
  }

  if (!baseOrganizations) {
    const adapterResults = await Promise.all([
      queryVerifiedFoodRescueDirectory({ lat: center.lat, lon: center.lon, radiusKm: fetchRadius }),
      queryGiveFoodUk({ lat: center.lat, lon: center.lon, countryCode: center.country_code, radiusKm: fetchRadius }),
      queryOverpassOsm({ lat: center.lat, lon: center.lon, radiusKm: fetchRadius }),
      queryPhotonOsm({ lat: center.lat, lon: center.lon, radiusKm: fetchRadius }),
      queryNominatimViewbox({ lat: center.lat, lon: center.lon, radiusKm: fetchRadius }),
      queryGooglePlaces({ lat: center.lat, lon: center.lon, radiusKm: fetchRadius, env }),
      queryCustomNgoDirectory({ lat: center.lat, lon: center.lon, radiusKm: fetchRadius, category: foodCategory, env }),
    ]);

    providers = adapterResults.map((r) => r.provider);
    const allItems = adapterResults.flatMap((r) => r.items || []);

    baseOrganizations = deduplicateAndRank(allItems, fetchRadius);

    // Cache only non-empty verified directory results for 30 minutes
    const anyDirectoryOk = providers.some((p) => p.status === 'ok');
    if (env.PREDICTIONS_KV && anyDirectoryOk && baseOrganizations.length > 0) {
      try {
        await env.PREDICTIONS_KV.put(
          cacheKey,
          JSON.stringify({ organizations: baseOrganizations, providers }),
          { expirationTtl: 1800 }
        );
      } catch {
        // Non-blocking
      }
    }
  }

  const radiusFiltered = baseOrganizations.filter(
    (org) => org.distance_km === null || org.distance_km === undefined || org.distance_km <= clampedRadius
  );

  // Apply non-destructive local filters (search text & food category)
  const qNorm = normalizeText(query);
  const catFilter = foodCategory && foodCategory !== 'All' && FOOD_CATEGORIES.includes(foodCategory) ? foodCategory : null;

  const filtered = radiusFiltered.filter((org) => {
    if (qNorm) {
      const hay = normalizeText(`${org.name} ${org.address} ${org.city} ${org.organization_type} ${org.operator || ''}`);
      if (!hay.includes(qNorm)) return false;
    }
    if (catFilter) {
      if (!Array.isArray(org.accepted_food_types) || !org.accepted_food_types.includes(catFilter)) {
        return false;
      }
    }
    return true;
  });

  const activeProviderErrors = providers.filter((p) => p.status === 'error' || p.status === 'unavailable');
  const activeHealthyCount = providers.filter((p) => p.status === 'ok').length;

  return {
    status: 200,
    data: {
      search_center: {
        lat: roundTo(center.lat, 5),
        lon: roundTo(center.lon, 5),
        display_name: center.display_name,
        city: center.city,
        country_code: center.country_code,
        radius_km: clampedRadius,
      },
      total_before_filters: radiusFiltered.length,
      total_results: filtered.length,
      organizations: filtered,
      providers,
      directory_degraded: activeHealthyCount === 0 && activeProviderErrors.length > 0,
      cached: fromCache,
    },
  };
}

export function getNgoProviderCapabilities(env = {}) {
  return {
    providers: [
      {
        id: 'verified_food_rescue',
        name: 'Verified Food-Rescue Registry',
        configured: true,
        scope: 'Verified regional food banks & FSSAI IFSA food-rescue hubs',
      },
      {
        id: 'openstreetmap',
        name: 'OpenStreetMap (Overpass + Photon + Nominatim)',
        configured: true,
        scope: 'Global food banks, soup kitchens, community food sharing & NGO offices',
      },
      {
        id: 'givefood_uk',
        name: 'GiveFood UK Directory',
        configured: true,
        scope: 'Verified UK food banks & current item needs',
      },
      {
        id: 'google_places',
        name: 'Google Places API',
        configured: Boolean(env?.GOOGLE_PLACES_API_KEY),
        scope: 'Optional commercial/local directory enrichment (requires GOOGLE_PLACES_API_KEY)',
      },
      {
        id: 'custom_ngo_directory',
        name: 'Custom Regional NGO Directory Adapter',
        configured: Boolean(env?.NGO_DIRECTORY_API_URL),
        scope: 'Optional integration feed (requires NGO_DIRECTORY_API_URL)',
      },
    ],
  };
}
