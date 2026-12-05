/**
 * Photos for the dev seed's sample tools (`seed:seedPhotos`), one per tool in `SEED_TOOLS`.
 *
 * Openly licensed photos from Wikimedia Commons, for the dev seed only; do not ship them as
 * product imagery. CC BY and CC BY-SA require crediting the author and the license: the credits
 * are in docs/lending.md ("Photo credits"). Keep that table in sync when this list changes.
 *
 * `url` is a 1280px-wide JPEG rendition; `source` is the file's Commons page.
 */
export interface SeedImage {
  /** Exact name of the seeded tool (`SEED_TOOLS[].name` in seed.ts). */
  tool: string
  url: string
  source: string
  author: string
  license: string
  /** `null` for public-domain files without a license deed. */
  licenseUrl: string | null
}

export const SEED_IMAGES: readonly SeedImage[] = [
  {
    tool: 'Cordless drill',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Black_%26_Decker_Cordless_20V_Drill.jpg?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:Black_%26_Decker_Cordless_20V_Drill.jpg',
    author: 'TaurusEmerald',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    tool: 'Wheelbarrow',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Feeringbury_Manor_garden_wheelbarrow%2C_Feering_Essex_England.jpg?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:Feeringbury_Manor_garden_wheelbarrow,_Feering_Essex_England.jpg',
    author: 'Acabashi',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    tool: 'Camping stove',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Butane_camp_stove.JPG?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:Butane_camp_stove.JPG',
    author: 'Oaktree b',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    tool: 'Socket wrench set',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/TOOLKIT.jpg?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:TOOLKIT.jpg',
    author: 'Abduldedysubhansyah',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    tool: 'Pressure washer',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Sealey_PC2952_Pressure_Washer_(4295125564).jpg?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:Sealey_PC2952_Pressure_Washer_(4295125564).jpg',
    author: 'Mark Hunter',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
  },
  {
    tool: 'Folding ladder',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Just_a_stepladder_standing_at_a_street_corner.jpg?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:Just_a_stepladder_standing_at_a_street_corner.jpg',
    author: 'Ser Amantio di Nicolao',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    tool: 'Circular saw',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/JCB_Circular_Saw_(28835151736).jpg?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:JCB_Circular_Saw_(28835151736).jpg',
    author: 'George Gillams from Southampton, UK',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
  },
  {
    tool: 'Claw hammer and nail set',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Hammer-1629587.jpg?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:Hammer-1629587.jpg',
    author: 'Grieslightnin',
    license: 'CC0',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
  },
  {
    tool: 'Four-person tent',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Dome_tent.JPG?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:Dome_tent.JPG',
    author: 'Paste',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  },
  {
    tool: 'Carpet cleaner',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Floor_cleaner_inside_Sullivan_Hall.jpg?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:Floor_cleaner_inside_Sullivan_Hall.jpg',
    author: 'Ktr101',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  },
  {
    tool: 'Hedge trimmer',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/Hedge_trimmers.JPG?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:Hedge_trimmers.JPG',
    author: 'KVDP',
    license: 'Public domain',
    licenseUrl: null,
  },
  {
    tool: 'Stand mixer',
    url: 'https://commons.wikimedia.org/wiki/Special:FilePath/White_KitchenAid_mixer_(KSM150PSWH).jpg?width=1280',
    source: 'https://commons.wikimedia.org/wiki/File:White_KitchenAid_mixer_(KSM150PSWH).jpg',
    author: 'Your Best Digs',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
  },
]
