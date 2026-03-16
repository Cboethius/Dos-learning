import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

function die(msg) {
  console.error(msg);
  process.exit(1);
}

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { stdio: 'inherit', ...opts });
  return res.status === 0;
}

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
}

function parseTime(t) {
  if (!/^\d{2}:\d{2}:\d{2}(\.\d+)?$/.test(t)) return null;
  return t;
}

function resolveFromCwd(p) {
  // JSON paths are relative to project root (where this script is run)
  return path.resolve(process.cwd(), p);
}

function clipOne({ inFile, outFile, start, end, reencode }) {
  ensureDir(path.dirname(outFile));
  const baseArgs = ['-hide_banner', '-y', '-ss', start, '-to', end, '-i', inFile];

  const args = reencode
    ? [...baseArgs, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outFile]
    : [...baseArgs, '-c', 'copy', outFile];

  return run('ffmpeg', args);
}

function concatSegments({ segmentFiles, outFile, reencode, tmpDir }) {
  ensureDir(path.dirname(outFile));
  ensureDir(tmpDir);

  const listFile = path.join(tmpDir, `concat_${Date.now()}.txt`);
  const listBody = segmentFiles.map(f => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n';
  fs.writeFileSync(listFile, listBody, 'utf8');

  const args = reencode
    ? ['-hide_banner', '-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outFile]
    : ['-hide_banner', '-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', outFile];

  const ok = run('ffmpeg', args);
  try { fs.unlinkSync(listFile); } catch {}
  return ok;
}

function fileExists(p) {
  try {
    fs.accessSync(p, fs.constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

function main() {
  const mapPathArg = process.argv[2];
  if (!mapPathArg) die('Usage: node tools/cut_clips.mjs tools/chapters/day1.json');

  const mapPath = resolveFromCwd(mapPathArg);
  if (!fileExists(mapPath)) die(`Chapter map not found: ${mapPath}`);

  const map = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
  const rawDir = resolveFromCwd(map.rawDir || './assets/videos/raw');
  const clipsDir = resolveFromCwd(map.clipsDir || './assets/videos/clips');
  const topics = map.topics || [];

  if (!Array.isArray(topics) || topics.length === 0) die('No topics found in chapter map.');
  ensureDir(clipsDir);

  const tmpDir = resolveFromCwd('./tools/.tmp_clips');
  ensureDir(tmpDir);

  let anyFailed = false;

  for (const t of topics) {
    const clipFilename = t.clipFilename || `${t.topicId || 'topic'}.mp4`;
    const outFile = path.join(clipsDir, clipFilename);
    const sources = t.sources || [];

    if (!t.topicId) {
      console.warn('Skipping topic with missing topicId.');
      continue;
    }
    if (!Array.isArray(sources) || sources.length === 0) {
      console.warn(`Skipping ${t.topicId}: no sources configured.`);
      continue;
    }

    console.log(`\n==> Cutting ${t.topicId} -> ${path.relative(process.cwd(), outFile)}`);

    const segmentFiles = [];
    let segIdx = 0;

    for (const s of sources) {
      const start = parseTime(s.start);
      const end = parseTime(s.end);
      if (!start || !end) {
        console.error(`  Invalid start/end for ${t.topicId}. Expected HH:MM:SS or HH:MM:SS.mmm`);
        anyFailed = true;
        continue;
      }
      if (start === end) {
        console.error(`  Start equals end for ${t.topicId} (${start}). Fill in real timestamps.`);
        anyFailed = true;
        continue;
      }

      const inFile = path.join(rawDir, s.rawFilename || '');
      if (!fileExists(inFile)) {
        console.error(`  Missing raw file: ${path.relative(process.cwd(), inFile)}`);
        anyFailed = true;
        continue;
      }

      const segFile = path.join(tmpDir, `${t.topicId}_${segIdx++}.mp4`);
      // Try stream copy first; fall back to re-encode if needed.
      const ok = clipOne({ inFile, outFile: segFile, start, end, reencode: false }) || clipOne({ inFile, outFile: segFile, start, end, reencode: true });
      if (!ok) {
        console.error(`  Failed to cut segment for ${t.topicId}`);
        anyFailed = true;
        continue;
      }
      segmentFiles.push(segFile);
    }

    if (segmentFiles.length === 0) {
      console.error(`  No segments produced for ${t.topicId}`);
      anyFailed = true;
      continue;
    }

    if (segmentFiles.length === 1) {
      ensureDir(path.dirname(outFile));
      fs.copyFileSync(segmentFiles[0], outFile);
      console.log(`  Wrote ${path.relative(process.cwd(), outFile)}`);
    } else {
      const ok =
        concatSegments({ segmentFiles, outFile, reencode: false, tmpDir }) ||
        concatSegments({ segmentFiles, outFile, reencode: true, tmpDir });

      if (!ok) {
        console.error(`  Failed to concatenate segments for ${t.topicId}`);
        anyFailed = true;
        continue;
      }
      console.log(`  Wrote ${path.relative(process.cwd(), outFile)}`);
    }
  }

  // Cleanup tmp segments
  try {
    for (const f of fs.readdirSync(tmpDir)) {
      if (f.endsWith('.mp4')) fs.unlinkSync(path.join(tmpDir, f));
    }
  } catch {}

  if (anyFailed) {
    console.error('\nSome clips were not generated. Fix chapter timestamps and ensure raw MP4 files exist, then rerun.');
    process.exit(2);
  }
  console.log('\nAll clips generated.');
}

main();

