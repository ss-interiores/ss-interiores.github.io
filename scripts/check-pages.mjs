// Validate the actual Pages artifact against the Angular views and the published catalogue.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import { parse } from 'parse5';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, 'dist/ss-interiores/browser');

// Read the same public inputs as app.html, independently of the static route generator.
const bundle = await build({
  stdin: {
    resolveDir: path.join(root, 'src/app/shared'),
    contents: `
      export { COLLECTIONS } from './collections';
      export { projectPhoto, roomPhoto } from './project-photo';
      export { HOME_HERO_PHOTO, ROOM_PAGES } from './route-heroes';
      export { PHOTO_SIZES, responsivePhoto } from './responsive-photo';`,
  },
  platform: 'node',
  format: 'esm',
  bundle: true,
  write: false,
});
const {
  COLLECTIONS,
  projectPhoto,
  roomPhoto,
  HOME_HERO_PHOTO,
  ROOM_PAGES,
  PHOTO_SIZES,
  responsivePhoto,
} = await import(
  `data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].contents).toString('base64')}`
);

function imagePreloads(head) {
  return head.childNodes
    .filter((node) => node.tagName === 'link')
    .map((link) => Object.fromEntries(link.attrs.map(({ name, value }) => [name, value])))
    .filter((link) => link.rel === 'preload' && link.as === 'image');
}

async function checkVariant(source) {
  const [file, width] = source.trim().split(/\s+/);
  assert.match(file, /^images\/otimizadas\/[\w/-]+\.webp$/);
  const image = sharp(path.join(output, file));
  const metadata = await image.metadata();
  assert.equal(metadata.format, 'webp', file);
  assert.equal(`${metadata.width}w`, width, file);
  await image.stats(); // Decode pixels too. A complete header can hide a truncated image.
}

async function checkPage(route, original, sizes) {
  const html = await readFile(path.join(output, route, 'index.html'), 'utf8');
  const document = parse(html).childNodes.find((node) => node.tagName === 'html');
  const head = document.childNodes.find((node) => node.tagName === 'head');
  const body = document.childNodes.find((node) => node.tagName === 'body');
  assert(
    body.childNodes.some((node) => node.tagName === 'app-root'),
    `Missing app-root on ${route}`,
  );
  const preloads = imagePreloads(head);
  assert.equal(preloads.length, 1, `Expected one hero preload on ${route}`);
  const [link] = preloads;
  const photo = responsivePhoto(original, sizes);
  assert(photo.srcset, `No optimized cover for ${route}`);
  assert.equal(link.type, 'image/webp', route);
  assert.equal(link.imagesrcset, photo.srcset, `Wrong cover on ${route}`);
  assert.equal(link.imagesizes, sizes, route);
  for (const source of link.imagesrcset.split(',')) await checkVariant(source);
  console.log(`OK ${route} — ${original}`);
}

const slugs = COLLECTIONS.map((project) => project.slug).sort();
assert(slugs.length > 0, 'Empty project catalogue');
for (const slug of slugs) assert.match(slug, /^[a-z0-9-]+$/);
const projects = await readdir(path.join(output, 'projetos'), { withFileTypes: true });
assert.deepEqual(
  projects
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort(),
  slugs,
);
await checkPage('/', HOME_HERO_PHOTO, PHOTO_SIZES.homeHero);
for (const project of COLLECTIONS) {
  const room = ROOM_PAGES[project.slug];
  const cover = room ? roomPhoto(room.slug, room.gallery[0].view) : projectPhoto(project.image);
  await checkPage(
    `/projetos/${project.slug}`,
    cover,
    room ? PHOTO_SIZES.roomHero : PHOTO_SIZES.detailCover,
  );
}
