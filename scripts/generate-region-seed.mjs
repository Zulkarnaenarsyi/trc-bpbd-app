import fs from 'node:fs';
import path from 'node:path';

const REQUIRED_COLUMNS = [
  'region_code',
  'region_name',
  'district_code',
  'district_name',
  'subdistrict_code',
  'subdistrict_name',
];

const EXPECTED_COUNTS = {
  regions: 6,
  districts: 44,
  subdistricts: 267,
};

function parseArgs(argv) {
  const args = {
    input: path.join('assets', 'master-wilayah.csv'),
    output: path.join('supabase', 'seed_wilayah.sql'),
    dryRun: false,
    allowPartial: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') {
      args.dryRun = true;
    } else if (arg === '--allow-partial') {
      args.allowPartial = true;
    } else if (arg === '--input' && argv[i + 1]) {
      args.input = argv[i + 1];
      i += 1;
    } else if (arg === '--output' && argv[i + 1]) {
      args.output = argv[i + 1];
      i += 1;
    } else {
      throw new Error(`Argumen tidak dikenal: ${arg}`);
    }
  }

  return args;
}

function parseCsvLine(line, delimiter) {
  const fields = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];

    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }

  if (inQuotes) {
    throw new Error('Tanda kutip ganda (") tidak tertutup.');
  }

  fields.push(current.trim());
  return fields;
}

function getRegionSortOrder(name, fallbackOrder) {
  const lower = name.toLowerCase();
  if (lower.includes('jakarta pusat')) return 1;
  if (lower.includes('jakarta utara')) return 2;
  if (lower.includes('jakarta barat')) return 3;
  if (lower.includes('jakarta selatan')) return 4;
  if (lower.includes('jakarta timur')) return 5;
  if (lower.includes('kepulauan seribu')) return 6;
  return fallbackOrder;
}

function sqlString(value) {
  if (value === null || value === undefined || value === '') {
    return 'NULL';
  }
  return `'${String(value).replace(/'/g, "''")}'`;
}

function sqlNumber(value) {
  if (value === null || value === undefined) {
    return 'NULL';
  }
  return String(value);
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!fs.existsSync(args.input)) {
    console.error(`File input tidak ditemukan: ${args.input}`);
    console.error(
      'Siapkan master-wilayah.csv berdasarkan assets/master-wilayah-template.csv.'
    );
    process.exit(1);
  }

  const raw = fs.readFileSync(args.input, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw
    .split(/\r?\n/)
    .map((line, index) => ({ line, lineNo: index + 1 }))
    .filter(({ line }) => line.trim() !== '');

  if (lines.length < 2) {
    console.error('CSV kosong atau hanya berisi baris header.');
    process.exit(1);
  }

  const headerLine = lines[0].line;
  const delimiter =
    headerLine.includes(';') && !headerLine.includes(',') ? ';' : ',';
  const headers = parseCsvLine(headerLine, delimiter).map((h) =>
    h.toLowerCase().trim()
  );

  const indexOfCol = new Map();
  headers.forEach((name, idx) => {
    if (name && !indexOfCol.has(name)) {
      indexOfCol.set(name, idx);
    }
  });

  const missingCols = REQUIRED_COLUMNS.filter((col) => !indexOfCol.has(col));
  if (missingCols.length > 0) {
    console.error(`Kolom wajib tidak ditemukan: ${missingCols.join(', ')}`);
    process.exit(1);
  }

  const getCell = (cells, colName) => {
    const idx = indexOfCol.get(colName);
    if (idx === undefined || idx >= cells.length) return '';
    return cells[idx].trim();
  };

  const errors = [];
  const regions = new Map();
  const districts = new Map();
  const subdistricts = new Map();

  for (let i = 1; i < lines.length; i += 1) {
    const { line, lineNo } = lines[i];
    let cells;
    try {
      cells = parseCsvLine(line, delimiter);
    } catch (err) {
      errors.push(`Baris ${lineNo}: ${err.message}`);
      continue;
    }

    const regionCode = getCell(cells, 'region_code');
    const regionName = getCell(cells, 'region_name');
    const districtCode = getCell(cells, 'district_code');
    const districtName = getCell(cells, 'district_name');
    const subdistrictCode = getCell(cells, 'subdistrict_code');
    const subdistrictName = getCell(cells, 'subdistrict_name');
    const latRaw = getCell(cells, 'latitude');
    const lngRaw = getCell(cells, 'longitude');
    const coordSource = getCell(cells, 'coord_source') || null;

    if (
      !regionCode ||
      !regionName ||
      !districtCode ||
      !districtName ||
      !subdistrictCode ||
      !subdistrictName
    ) {
      errors.push(`Baris ${lineNo}: ada kolom wajib yang kosong.`);
      continue;
    }

    const existingRegion = regions.get(regionCode);
    if (existingRegion && existingRegion.name !== regionName) {
      errors.push(
        `Baris ${lineNo}: region_code "${regionCode}" memiliki nama berbeda ("${existingRegion.name}" vs "${regionName}").`
      );
    } else if (!existingRegion) {
      regions.set(regionCode, {
        code: regionCode,
        name: regionName,
        sortOrder: getRegionSortOrder(regionName, 10 + regions.size),
      });
    }

    const existingDistrict = districts.get(districtCode);
    if (existingDistrict) {
      if (
        existingDistrict.regionCode !== regionCode ||
        existingDistrict.name !== districtName
      ) {
        errors.push(
          `Baris ${lineNo}: district_code "${districtCode}" bentrok (${existingDistrict.regionCode}/${existingDistrict.name} vs ${regionCode}/${districtName}).`
        );
      }
    } else {
      districts.set(districtCode, {
        code: districtCode,
        name: districtName,
        regionCode,
      });
    }

    if (subdistricts.has(subdistrictCode)) {
      errors.push(
        `Baris ${lineNo}: subdistrict_code "${subdistrictCode}" duplikat.`
      );
      continue;
    }

    const hasLat = latRaw !== '';
    const hasLng = lngRaw !== '';
    let latitude = null;
    let longitude = null;

    if (hasLat !== hasLng) {
      errors.push(
        `Baris ${lineNo}: latitude dan longitude harus sama-sama terisi atau sama-sama kosong.`
      );
    } else if (hasLat && hasLng) {
      latitude = Number(latRaw);
      longitude = Number(lngRaw);
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        errors.push(
          `Baris ${lineNo}: koordinat bukan angka valid (gunakan titik "." untuk desimal).`
        );
      } else if (
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        errors.push(
          `Baris ${lineNo}: koordinat di luar rentang (${latitude}, ${longitude}).`
        );
      }
    }

    subdistricts.set(subdistrictCode, {
      code: subdistrictCode,
      name: subdistrictName,
      districtCode,
      latitude,
      longitude,
      coordSource,
    });
  }

  if (!args.allowPartial) {
    if (regions.size !== EXPECTED_COUNTS.regions) {
      errors.push(
        `Jumlah wilayah harus ${EXPECTED_COUNTS.regions}, ditemukan ${regions.size}.`
      );
    }
    if (districts.size !== EXPECTED_COUNTS.districts) {
      errors.push(
        `Jumlah kecamatan harus ${EXPECTED_COUNTS.districts}, ditemukan ${districts.size}.`
      );
    }
    if (subdistricts.size !== EXPECTED_COUNTS.subdistricts) {
      errors.push(
        `Jumlah kelurahan harus ${EXPECTED_COUNTS.subdistricts}, ditemukan ${subdistricts.size}.`
      );
    }
  }

  if (errors.length > 0) {
    console.error(`Validasi gagal (${errors.length} error):`);
    errors.slice(0, 30).forEach((err) => console.error(`- ${err}`));
    if (errors.length > 30) {
      console.error(`... dan ${errors.length - 30} error lainnya.`);
    }
    process.exit(1);
  }

  console.log(
    `Validasi lolos: ${regions.size} wilayah, ${districts.size} kecamatan, ${subdistricts.size} kelurahan (delimiter "${delimiter}").`
  );

  if (args.dryRun) {
    console.log('Mode --dry-run aktif: file SQL tidak ditulis.');
    return;
  }

  const sortedRegions = [...regions.values()].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.code.localeCompare(b.code)
  );
  const sortedDistricts = [...districts.values()].sort((a, b) =>
    a.code.localeCompare(b.code)
  );
  const sortedSubdistricts = [...subdistricts.values()].sort((a, b) =>
    a.code.localeCompare(b.code)
  );

  const sqlLines = [
    '-- =============================================================================',
    '-- TRC BPBD DKI Jakarta - T-006 Master Wilayah (Generated SQL)',
    `-- Sumber: ${args.input}`,
    `-- Jumlah: ${sortedRegions.length} wilayah, ${sortedDistricts.length} kecamatan, ${sortedSubdistricts.length} kelurahan`,
    '-- Aman dijalankan berulang (idempotent).',
    '-- =============================================================================',
    '',
    'BEGIN;',
    '',
    '-- 1. Wilayah',
    'INSERT INTO public.regions (code, name, sort_order)',
    'VALUES',
    sortedRegions
      .map(
        (r, idx) =>
          `  (${sqlString(r.code)}, ${sqlString(r.name)}, ${r.sortOrder})${idx === sortedRegions.length - 1 ? '' : ','}`
      )
      .join('\n'),
    'ON CONFLICT (code) DO UPDATE SET',
    '  name = EXCLUDED.name,',
    '  sort_order = EXCLUDED.sort_order;',
    '',
    '-- 2. Kecamatan',
    'INSERT INTO public.districts (region_id, code, name)',
    'SELECT rg.id, v.code, v.name',
    'FROM (VALUES',
    sortedDistricts
      .map(
        (d, idx) =>
          `  (${sqlString(d.regionCode)}, ${sqlString(d.code)}, ${sqlString(d.name)})${idx === sortedDistricts.length - 1 ? '' : ','}`
      )
      .join('\n'),
    ') AS v(region_code, code, name)',
    'JOIN public.regions rg ON rg.code = v.region_code',
    'ON CONFLICT (code) DO UPDATE SET',
    '  region_id = EXCLUDED.region_id,',
    '  name = EXCLUDED.name;',
    '',
    '-- 3. Kelurahan',
    'INSERT INTO public.subdistricts (district_id, code, name, latitude, longitude, coord_source)',
    'SELECT d.id, v.code, v.name, v.latitude, v.longitude, v.coord_source',
    'FROM (VALUES',
    sortedSubdistricts
      .map(
        (s, idx) =>
          `  (${sqlString(s.districtCode)}, ${sqlString(s.code)}, ${sqlString(s.name)}, ${sqlNumber(s.latitude)}::double precision, ${sqlNumber(s.longitude)}::double precision, ${sqlString(s.coordSource)}::text)${idx === sortedSubdistricts.length - 1 ? '' : ','}`
      )
      .join('\n'),
    ') AS v(district_code, code, name, latitude, longitude, coord_source)',
    'JOIN public.districts d ON d.code = v.district_code',
    'ON CONFLICT (code) DO UPDATE SET',
    '  district_id = EXCLUDED.district_id,',
    '  name = EXCLUDED.name,',
    '  latitude = COALESCE(EXCLUDED.latitude, public.subdistricts.latitude),',
    '  longitude = COALESCE(EXCLUDED.longitude, public.subdistricts.longitude),',
    '  coord_source = COALESCE(EXCLUDED.coord_source, public.subdistricts.coord_source);',
    '',
    'COMMIT;',
    '',
  ];

  fs.mkdirSync(path.dirname(args.output), { recursive: true });
  fs.writeFileSync(args.output, sqlLines.join('\n'), 'utf8');
  console.log(`Berhasil menulis SQL ke: ${args.output}`);
}

main();