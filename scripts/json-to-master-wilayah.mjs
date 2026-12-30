import fs from 'node:fs';

const inPath = process.argv[2] || 'assets/wilayah-dki-raw.json';
const outPath = process.argv[3] || 'assets/master-wilayah.csv';

const raw = JSON.parse(fs.readFileSync(inPath, 'utf8'));
const items = Array.isArray(raw.data) ? raw.data : [];

const pad2 = (v) => String(v).trim().padStart(2, '0');

const toTitleCase = (str) =>
  String(str)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const cleanRegionName = (name) => {
  const n = String(name).trim().toUpperCase();
  if (n.includes('KEP.SERIBU') || n.includes('KEP. SERIBU')) return 'Kepulauan Seribu';
  return toTitleCase(name);
};

const cleanDistrictName = (name) =>
  toTitleCase(String(name).replace(/^KEP\.\s*/i, 'Kepulauan '));

const cleanSubdistrictName = (name) =>
  toTitleCase(String(name).replace(/^P\.\s*/i, 'Pulau '));

const regions = new Set();
const districts = new Set();
const subdistricts = new Set();

const sorted = [...items].sort((a, b) => {
  const codeA = `${pad2(a.nomor_provinsi)}.${pad2(a.nomor_kabupaten)}.${pad2(a.nomor_kecamatan)}.${String(a.nomor_kelurahan).trim()}`;
  const codeB = `${pad2(b.nomor_provinsi)}.${pad2(b.nomor_kabupaten)}.${pad2(b.nomor_kecamatan)}.${String(b.nomor_kelurahan).trim()}`;
  return codeA.localeCompare(codeB);
});

const rows = [
  'region_code,region_name,district_code,district_name,subdistrict_code,subdistrict_name,latitude,longitude,coord_source',
];

for (const item of sorted) {
  const prov = pad2(item.nomor_provinsi);
  const kab = pad2(item.nomor_kabupaten);
  const kec = pad2(item.nomor_kecamatan);
  const kel = String(item.nomor_kelurahan).trim();

  const regionCode = `${prov}.${kab}`;
  const districtCode = `${regionCode}.${kec}`;
  const subdistrictCode = `${districtCode}.${kel}`;

  const regionName = cleanRegionName(item.nama_kabupaten);
  const districtName = cleanDistrictName(item.nama_kecamatan);
  const subdistrictName = cleanSubdistrictName(item.nama_kelurahan);

  regions.add(regionCode);
  districts.add(districtCode);
  subdistricts.add(subdistrictCode);

  rows.push(
    `${regionCode},"${regionName}",${districtCode},"${districtName}",${subdistrictCode},"${subdistrictName}",,,`
  );
}

fs.mkdirSync('assets', { recursive: true });
fs.writeFileSync(outPath, rows.join('\n') + '\n', 'utf8');

console.log(`Selesai -> ${outPath}`);
console.log(`Wilayah   : ${regions.size} (target: 6)`);
console.log(`Kecamatan : ${districts.size} (target: 44)`);
console.log(`Kelurahan : ${subdistricts.size} (target: 267)`);
