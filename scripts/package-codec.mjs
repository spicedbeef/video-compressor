import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const dir='dist/codec/0.12.10';
await mkdir(dir,{recursive:true});
for(const [ext,digest] of Object.entries({
  js:'b266ab5b952555881dd6310663986994a182acb2b7ff25cf10a25f7a37ac2b21',
  wasm:'9f57947a5bd530d8f00c5b3f2cb2a3492faa7e5d823315342d6a8656d0a6b7b7'
})){
  const bytes=await readFile(`node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.${ext}`);
  if(createHash('sha256').update(bytes).digest('hex')!==digest)throw Error('Unexpected codec build');
  const path=`${dir}/core.${ext}`;
  if(ext==='js')await writeFile(path,bytes);
  else {
    const split=16*1024*1024;
    await writeFile(path+'.0',bytes.subarray(0,split));
    await writeFile(path+'.1',bytes.subarray(split));
  }
}
