export type Exhibit = {
  id: string;
  label: string;
  alt: string;
  file: string;
  tags?: string[];
};

export const EXHIBITS: Exhibit[] = [
  {
    id: 'briefcase',
    label: 'Briefcase',
    alt: 'A brown leather briefcase with a brass clasp.',
    file: '/exhibits/briefcase.svg',
    tags: ['evidence', 'business'],
  },
  {
    id: 'clown-nose',
    label: 'Clown Nose',
    alt: 'A bright red round clown nose.',
    file: '/exhibits/clown-nose.svg',
    tags: ['comedy', 'silly'],
  },
  {
    id: 'rubber-chicken',
    label: 'Rubber Chicken',
    alt: 'A rubber chicken with an orange beak and a red comb.',
    file: '/exhibits/rubber-chicken.svg',
    tags: ['comedy', 'prop'],
  },
  {
    id: 'tiny-robot',
    label: 'Tiny Robot',
    alt: 'A boxy teal robot head with an antenna and bright eyes.',
    file: '/exhibits/tiny-robot.svg',
    tags: ['technology', 'gaming'],
  },
  {
    id: 'trophy',
    label: 'Trophy',
    alt: 'A brass trophy cup with handles and a dark base.',
    file: '/exhibits/trophy.svg',
    tags: ['award', 'winner'],
  },
  {
    id: 'angry-goose',
    label: 'Angry Goose',
    alt: 'An angry white goose head with an orange beak and a furrowed brow.',
    file: '/exhibits/angry-goose.svg',
    tags: ['animal', 'chaos'],
  },
  {
    id: 'wifi-router',
    label: 'Wi-Fi Router',
    alt: 'A teal Wi-Fi router with two antennas and signal waves.',
    file: '/exhibits/wifi-router.svg',
    tags: ['technology', 'connection'],
  },
  {
    id: 'dumpster-fire',
    label: 'Dumpster Fire',
    alt: 'A teal dumpster with flames rising from the open lid.',
    file: '/exhibits/dumpster-fire.svg',
    tags: ['chaos', 'disaster'],
  },
  {
    id: 'cat-witness',
    label: 'Cat Witness',
    alt: 'A teal cat head with pointed ears, whiskers, and watchful eyes.',
    file: '/exhibits/cat-witness.svg',
    tags: ['animal', 'witness'],
  },
  {
    id: 'rubber-duck',
    label: 'Rubber Duck',
    alt: 'A yellow rubber duck with an orange beak.',
    file: '/exhibits/rubber-duck.svg',
    tags: ['bath', 'comedy'],
  },
  {
    id: 'banana',
    label: 'Banana',
    alt: 'A curved yellow banana with a dark tip.',
    file: '/exhibits/banana.svg',
    tags: ['food', 'scale'],
  },
  {
    id: 'tiny-car',
    label: 'Tiny Car',
    alt: 'A small red car with teal windows and round wheels.',
    file: '/exhibits/tiny-car.svg',
    tags: ['vehicle', 'travel'],
  },
  {
    id: 'wifi-ghost',
    label: 'Wi-Fi Ghost',
    alt: 'A pale ghost with a teal Wi-Fi symbol on its chest.',
    file: '/exhibits/wifi-ghost.svg',
    tags: ['supernatural', 'technology'],
  },
  {
    id: 'pizza-slice',
    label: 'Pizza Slice',
    alt: 'A triangular pizza slice with a crust and pepperoni.',
    file: '/exhibits/pizza-slice.svg',
    tags: ['food', 'late-night'],
  },
  {
    id: 'gavel',
    label: 'Gavel',
    alt: 'A wooden judge gavel with a brass mallet head and a sound block.',
    file: '/exhibits/gavel.svg',
    tags: ['court', 'verdict'],
  },
  {
    id: 'friendly-alien',
    label: 'Friendly Alien',
    alt: 'A smiling green alien head with antennae and big eyes.',
    file: '/exhibits/friendly-alien.svg',
    tags: ['space', 'friendly'],
  },
];

const EXHIBIT_BY_ID = new Map(EXHIBITS.map((exhibit) => [exhibit.id, exhibit]));

export function getExhibitById(id: string): Exhibit | undefined {
  return EXHIBIT_BY_ID.get(id);
}