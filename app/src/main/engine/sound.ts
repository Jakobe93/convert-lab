// FiveM sound resource: audio files to a native GTA sound bank (.awc), its sound data
// (.dat54.rel), the fxmanifest and an optional /testaudio command. The same pipeline as
// Renewed Audiotool (GPL-3.0, github.com/Renewed-Scripts/Audiotool), with CodeWalker.Core doing
// the binary files through cwhelper.
import { existsSync } from 'node:fs';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBuild } from '../../shared/sound';
import type { SoundBuild, SoundResult } from '../../shared/types';
import { run, type Tools } from './run';

/** CodeWalker's ADPCM encoder writes past its buffer on a partial 8192-byte block, so the PCM
 * data is padded with silence to whole blocks (Audiotool's WavConverter found this). */
const ADPCM_BLOCK = 8192;
/** Above this a sound needs the streamed AWC layout, which is not built yet. */
const STREAM_LIMIT = 12 * 1024 * 1024;
const MARKER = '-- Built by Convert Lab';

function wavHeader(dataBytes: number, rate: number): Buffer {
  const h = Buffer.alloc(44);

  h.write('RIFF', 0, 'latin1');
  h.writeInt32LE(36 + dataBytes, 4);
  h.write('WAVE', 8, 'latin1');
  h.write('fmt ', 12, 'latin1');
  h.writeInt32LE(16, 16);
  h.writeInt16LE(1, 20); // PCM
  h.writeInt16LE(1, 22); // mono: CodeWalker only takes mono
  h.writeInt32LE(rate, 24);
  h.writeInt32LE(rate * 2, 28);
  h.writeInt16LE(2, 32);
  h.writeInt16LE(16, 34);
  h.write('data', 36, 'latin1');
  h.writeInt32LE(dataBytes, 40);

  return h;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function awcXml(sounds: { name: string; samples: number }[], rate: number): string {
  const items = sounds.map((s) => `    <Item>
      <Name>${esc(s.name)}</Name>
      <FileName>${esc(s.name)}.wav</FileName>
      <Chunks>
        <Item><Type>peak</Type></Item>
        <Item><Type>data</Type></Item>
        <Item>
          <Type>format</Type>
          <Codec>ADPCM</Codec>
          <Samples value="${s.samples}" />
          <SampleRate value="${rate}" />
          <Headroom value="-200" />
          <PlayBegin value="0" />
          <PlayEnd value="0" />
          <LoopBegin value="0" />
          <LoopEnd value="0" />
          <LoopPoint value="-1" />
          <Peak unk="0" />
        </Item>
      </Chunks>
    </Item>`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<AudioWaveContainer>
  <Version value="1" />
  <ChunkIndices value="True" />
  <Streams>
${items.join('\n')}
  </Streams>
</AudioWaveContainer>
`;
}

function relXml(b: SoundBuild): string {
  const simple = b.sounds.map((s) => `    <Item type="SimpleSound">
      <Name>${esc(s.name)}_sp</Name>
      <Header>
        <Flags value="0x00008004" />
        <Volume value="${Math.round(s.volume)}" />
        <Category>${s.volume > 200 ? 'scripted_louder' : 'scripted'}</Category>
      </Header>
      <ContainerName>audiodirectory/${esc(b.bank)}</ContainerName>
      <FileName>${esc(s.name)}</FileName>
      <WaveSlotNum value="0" />
    </Item>`);
  const set = b.sounds.map((s) => `        <Item>
          <ScriptName>${esc(s.name)}</ScriptName>
          <ChildSound>${esc(s.name)}_sp</ChildSound>
        </Item>`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<Dat54>
  <Version value="7314721" />
  <ContainerPaths>
    <Item>audiodirectory\\${esc(b.bank)}</Item>
  </ContainerPaths>
  <Items>
${simple.join('\n')}
    <Item type="SoundSet">
      <Name>${esc(b.soundset)}</Name>
      <Header>
        <Flags value="0xAAAAAAAA" />
      </Header>
      <SoundSets>
${set.join('\n')}
      </SoundSets>
    </Item>
  </Items>
</Dat54>
`;
}

export function manifest(b: SoundBuild): string {
  return `${MARKER} (github.com/Jakobe93/convert-lab)
fx_version 'cerulean'
game 'gta5'
lua54 'yes'

files {
    'data/${b.bank}.dat54.rel',
    'audiodirectory/${b.bank}.awc',
}

data_file 'AUDIO_WAVEPACK' 'audiodirectory'
data_file 'AUDIO_SOUNDDATA' 'data/${b.bank}.dat'
${b.testCommand ? "\nclient_script 'client/test.lua'\n" : ''}`;
}

export function testLua(b: SoundBuild): string {
  const list = b.sounds.map((s) => `    '${s.name}',`).join('\n');

  return `${MARKER}: /testaudio plays every sound, /testaudio <name> plays one.
local BANK <const> = 'audiodirectory/${b.bank}'
local SOUNDSET <const> = '${b.soundset}'
local SOUNDS <const> = {
${list}
}

local function loadBank()
    local timeout = GetGameTimer() + 5000

    while not RequestScriptAudioBank(BANK, false) do
        if GetGameTimer() > timeout then return false end
        Wait(0)
    end

    return true
end

RegisterCommand('testaudio', function(_, args)
    if not loadBank() then
        print(('could not load the sound bank %s'):format(BANK))
        return
    end

    local list = args[1] and { args[1] } or SOUNDS

    for i = 1, #list do
        local name = list[i]
        local id = GetSoundId()

        print(('playing %s'):format(name))
        PlaySoundFromEntity(id, name, PlayerPedId(), SOUNDSET, false, 0)

        while not HasSoundFinished(id) do Wait(0) end

        ReleaseSoundId(id)
    end
end, false)
`;
}

/** The resource folder is replaced on every build, so it must be empty or one this tool made. */
async function claimFolder(folder: string, remove: boolean): Promise<void> {
  if (!existsSync(folder)) return;

  const entries = await readdir(folder);

  if (!entries.length) return;

  const fx = join(folder, 'fxmanifest.lua');
  const ours = existsSync(fx) && (await readFile(fx, 'utf8')).startsWith(MARKER);

  if (!ours) throw new Error(`${folder} already exists and was not made by Convert Lab. Pick another resource name.`);

  if (remove) await rm(folder, { recursive: true, force: true });
}

export async function buildSound(tools: Tools, b: SoundBuild, onProgress: (f: number, text: string) => void): Promise<SoundResult> {
  const problem = checkBuild(b);

  if (problem) throw new Error(problem);

  const folder = join(b.folder, b.resource);

  await claimFolder(folder, false);
  const work = await mkdtemp(join(tmpdir(), 'convertlab-sound-'));

  try {
    const wavs = join(work, 'wav');

    await mkdir(wavs);

    const prepared: { name: string; samples: number }[] = [];

    for (const [i, s] of b.sounds.entries()) {
      onProgress((i / b.sounds.length) * 0.7, `Preparing ${s.name}`);

      const raw = join(work, `${s.name}.pcm`);

      await run(tools.ffmpeg, ['-hide_banner', '-nostdin', '-y', '-i', s.path, '-vn', '-ac', '1', '-ar', String(b.sampleRate), '-f', 's16le', '-c:a', 'pcm_s16le', raw]);

      const pcm = await readFile(raw);

      if (!pcm.length) throw new Error(`${s.name}: the file has no sound in it`);

      const padded = Buffer.alloc(Math.ceil(pcm.length / ADPCM_BLOCK) * ADPCM_BLOCK);

      pcm.copy(padded);

      if (padded.length + 44 > STREAM_LIMIT) {
        const seconds = Math.floor(STREAM_LIMIT / 2 / b.sampleRate);

        throw new Error(`${s.name} is too long for a plain sound bank (over about ${seconds} s). Long sounds need the streamed layout, which is not built yet.`);
      }

      await writeFile(join(wavs, `${s.name}.wav`), Buffer.concat([wavHeader(padded.length, b.sampleRate), padded]));
      prepared.push({ name: s.name, samples: padded.length / 2 });
    }

    // Built in the temp folder and copied over at the end, so a failed build leaves no half
    // resource behind.
    const built = join(work, 'out');

    await mkdir(join(built, 'audiodirectory'), { recursive: true });
    await mkdir(join(built, 'data'), { recursive: true });

    const awc = join(work, `${b.bank}.awc.xml`);
    const rel = join(work, `${b.bank}.dat54.rel.xml`);

    await writeFile(awc, awcXml(prepared, b.sampleRate));
    await writeFile(rel, relXml(b));

    onProgress(0.75, 'Writing the sound bank');
    await run(tools.cwhelper, ['awc', awc, wavs, join(built, 'audiodirectory', `${b.bank}.awc`)]);
    onProgress(0.9, 'Writing the sound data');
    await run(tools.cwhelper, ['rel', rel, join(built, 'data', `${b.bank}.dat54.rel`)]);

    await writeFile(join(built, 'fxmanifest.lua'), manifest(b));

    const files = ['fxmanifest.lua', `audiodirectory/${b.bank}.awc`, `data/${b.bank}.dat54.rel`];

    if (b.testCommand) {
      await mkdir(join(built, 'client'), { recursive: true });
      await writeFile(join(built, 'client', 'test.lua'), testLua(b));
      files.push('client/test.lua');
    }

    await claimFolder(folder, true);
    await cp(built, folder, { recursive: true });

    onProgress(1, 'Done');

    return { folder, files };
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
