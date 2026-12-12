// Usage: node scripts/gen-screens.mjs [id-prefix ...]   (no args = all screens)
import fs from 'fs'; import path from 'path'; import { spawn } from 'child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const GEN = '/shared/store/ai-scaffold/skills/content-generation/scripts/generate.js';
const REF = 'reference-images/landscape/03-ice-kingdom.jpeg';
const screens = JSON.parse(fs.readFileSync(path.join(root,'scripts/screens.json'),'utf8'));
const only = process.argv.slice(2);
const STYLE = `Landscape 16:9 final mobile game screen for 'Seven Stone', a team arena game. Match the reference image's visual style EXACTLY: polished glossy 3D-cartoon casual-mobile-game look, an ice kingdom arena with a frozen blue floor with cracks, giant glowing cyan ice crystals on the left and right edges, snowy pine trees, icy cliffs, a purple-green aurora sky and falling snowflakes, soft rim lighting. Characters are the same cute chibi kids as the reference: Team RED wears red shirts with a triangle emblem, Team BLUE wears blue shirts with a square emblem. Stones are grey-brown rounded pebbles with a black number on top; the tower is a stack of 7 stones, biggest (7) at the bottom to smallest (1) on top, standing on a stone pad inside a glowing gold circle. Ice frisbees are glowing cyan discs. UI uses the reference's glossy rounded style: dark navy pill bars with white border, glossy round buttons, white bold rounded font with dark outline. Same 3/4 balcony camera angle. Keep all on-screen text short, crisp, correctly spelled and legible. Each stone number (1 to 7) exists exactly ONCE in the scene (either in the tower or on the floor, never duplicated). No watermarks. No extra text beyond what is listed.`;
const CTRL = {
  striker: "CONTROLS (strict): bottom-left joystick, and bottom-right exactly ONE big orange glossy round button labelled 'ACTION'. NO KICK button, NO STACK button, NO CHARGE-KICK button anywhere.",
  defender: "CONTROLS (strict): bottom-left joystick, and bottom-right exactly ONE big red glossy round button labelled 'KICK'. NO ACTION button, NO STACK button, NO CHARGE-KICK button anywhere.",
  none: "This is a menu/overlay screen: NO joystick and NO gameplay control buttons anywhere (no KICK, STACK, ACTION or CHARGE-KICK)."
};
const run = (s) => new Promise((res) => {
  const out = `screens/landscape/${s.id}.jpeg`;
  const prompt = `## File Input\n- *${REF}*: style reference for art style, UI look, character design, colours and camera angle (do not copy its layout, its text or its buttons; the reference's 'STACK', 'CHARGE-KICK' buttons must NOT appear)\n\n---\n\n## Text Reference\n- ${STYLE}\n\n---\n\n## File Output\n- One landscape 16:9 game screen image. ${s.scene} ${CTRL[s.ctrl||'none']}\n\n---\n\n## Text Output\n`;
  const abs=path.join(root,out), bak=abs+'.bak'; if(fs.existsSync(abs)) fs.renameSync(abs,bak);
  const p = spawn('node',[GEN],{cwd:root}); let o=''; p.stdout.on('data',d=>o+=d); p.stderr.on('data',d=>o+=d);
  p.on('close',()=>{  let ok=fs.existsSync(abs); if(ok){try{fs.unlinkSync(bak);}catch{}} else if(fs.existsSync(bak)) fs.renameSync(bak,abs); console.log(s.id, ok?'OK':'FAIL', ok?'':o.slice(0,400)); res(ok);});
  p.stdin.end(JSON.stringify({type:'image',prompt,references:[REF],output:[out],aspectRatio:'16:9',imageSize:'2K'}));
});
const runRetry = async (s)=>{ for(let a=0;a<3;a++){ if(await run(s)) return; console.log('retry',s.id);} };
const list = screens.filter(s=>!only.length||only.some(o=>s.id.startsWith(o)));
const N=4; let i=0;
await Promise.all(Array.from({length:N},async()=>{ while(i<list.length){ await runRetry(list[i++]); } }));
