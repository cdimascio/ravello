import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';

const directory = new URL('../content/shows/', import.meta.url);
const outputDirectory = new URL('../public/api/', import.meta.url);
const outputFile = new URL('../public/api/shows.json', import.meta.url);

await mkdir(outputDirectory, { recursive: true });
const files = (await readdir(directory)).filter((name) => name.endsWith('.json'));
const shows = await Promise.all(files.map(async (name) => JSON.parse(await readFile(new URL(name, directory), 'utf8'))));
shows.sort((a, b) => a.date.localeCompare(b.date));
await writeFile(outputFile, `${JSON.stringify(shows, null, 2)}\n`);
