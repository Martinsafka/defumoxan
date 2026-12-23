// Generates every app icon in public/ from one piece of SVG artwork.
// Run with `pnpm icons` after changing the drawing; the output is committed.
//
// The artwork is deliberately generic (a scored tablet with a reminder dot) — it is not
// the product's packaging or logo.
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const TEAL = '#0f766e'
const TEAL_LIGHT = '#14958b'
const AMBER = '#f59e0b'
const SIZE = 512

const publicDir = fileURLToPath(new URL('../public/', import.meta.url))

/** The tablet and its reminder dot on a 512 canvas, scaled around the centre. */
function artwork(scale) {
  return `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <circle cx="256" cy="264" r="150" fill="#0a4f49" opacity="0.35"/>
    <circle cx="256" cy="256" r="150" fill="#ffffff"/>
    <rect x="122" y="247" width="268" height="18" rx="9" fill="${TEAL}" opacity="0.3"
      transform="rotate(32 256 256)"/>
    <circle cx="378" cy="134" r="52" fill="${AMBER}" stroke="${TEAL}" stroke-width="16"/>
  </g>`
}

/**
 * @param {object} options
 * @param {number} options.radius corner radius of the background (0 = full bleed)
 * @param {number} options.scale size of the artwork; maskable icons keep it in the safe zone
 */
function iconSvg({ radius, scale }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${TEAL_LIGHT}"/>
      <stop offset="1" stop-color="${TEAL}"/>
    </linearGradient>
  </defs>
  <rect width="${SIZE}" height="${SIZE}" rx="${radius}" fill="url(#bg)"/>${artwork(scale)}
</svg>
`
}

/** Notification badge: Android keeps only the alpha channel, so it is a plain silhouette. */
const badgeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <defs>
    <mask id="score">
      <rect width="96" height="96" fill="#fff"/>
      <rect x="10" y="44" width="76" height="8" rx="4" fill="#000" transform="rotate(32 48 48)"/>
    </mask>
  </defs>
  <circle cx="48" cy="48" r="38" fill="#fff" mask="url(#score)"/>
</svg>
`

/** @param {{ opaque?: boolean }} [options] opaque drops the alpha channel (full-bleed icons) */
async function png(svg, size, file, { opaque = false } = {}) {
  let image = sharp(Buffer.from(svg), { density: 300 }).resize(size, size)
  if (opaque) image = image.flatten({ background: TEAL })
  await image.png({ compressionLevel: 9 }).toFile(`${publicDir}${file}`)
  console.log(`  ${file}`)
}

const rounded = iconSvg({ radius: 112, scale: 0.92 })
const fullBleed = iconSvg({ radius: 0, scale: 0.92 })
// Maskable icons may be cropped to a circle of 80 % of the width; 0.8 keeps the dot inside it.
const maskable = iconSvg({ radius: 0, scale: 0.8 })

await mkdir(`${publicDir}icons`, { recursive: true })
console.log('Writing icons to public/:')
await writeFile(`${publicDir}favicon.svg`, rounded)
console.log('  favicon.svg')
await png(rounded, 192, 'icons/icon-192.png')
await png(rounded, 512, 'icons/icon-512.png')
await png(maskable, 512, 'icons/maskable-512.png', { opaque: true })
// iOS rounds the corners itself and paints transparency black, so this one is full bleed.
await png(fullBleed, 180, 'icons/apple-touch-icon.png', { opaque: true })
await png(badgeSvg, 96, 'icons/badge-96.png')
