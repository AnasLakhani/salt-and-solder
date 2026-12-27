// Plays the finished iPhone app on a simulated phone of its own, and throws the phone away afterwards. node tools/iphone-check.mjs [--device="iPad (A16)"]
// Needs a Mac with Xcode. It never touches a simulator of yours. What it plays is in ios/SaltAndSolderUITests/PlayTest.swift.
import { spawn, execFileSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
if (process.platform !== 'darwin') { console.log('This check needs a Mac with Xcode.'); process.exit(1); }
process.chdir(path.join(import.meta.dirname, '..')); // always this project's own folders, wherever the command is typed

const arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3), device = arg('device') ?? 'iPhone 17', out = 'dev/iphone', t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s`, say = s => console.log(`${at()}       ${s}`);
const simctl = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(), home = fs.mkdtempSync(path.join(os.tmpdir(), 'salt-and-solder-')); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
// A new iPhone starts about 250 programs at once and wants 4 GB, which is more than a small Mac can take. The game needs none of these, so its phone starts without them.
// (com.apple.gamed looks useless too, but every start of a tested app waits ten seconds for it.)
const without = `PosterBoard chronod liveactivitiesd navd linkd accessibility.axassetsd
  assistant_cdmd assistant_service siriactionsd siriinferenced siriknowledged sirittsd siri.context.service siri.acousticsignature corespeechd voiced voicebankingd speechmodeltrainingd
  intelligenceplatformd intelligencecontextd intelligenceflowd intelligencetasksd generativeexperiencesd knowledgeconstructiond naturallanguaged textunderstandingd modelcatalogd modelmanagerd mlhostd mlruntimed
  suggestd parsecd parsec-fbf proactiveeventtrackerd searchd searchtoold spotlightknowledged spotlightknowledged.updater corespotlightservice
  amsaccountsd amsengagementd amsondevicestoraged cloudd cloudphotod ckdiscretionaryd cloudsettingssyncagent bird syncdefaultsd icloudmailagent appstored appstorecomponentsd apsd itunescloudd itunesstored videosubscriptionsd musicd passd financed
  email.maild exchangesyncd dataaccess.dataaccessd calaccessd remindd contacts.postersyncd peopled familycircled FamilyControlsAgent familynotification ScreenTimeAgent ScreenTimeSettingsAgent UsageTrackingAgent
  healthd healthappd healthcontentd healtheventsd healthrecordsd finhealthd homed homeeventsd fitcore fitcore.session fitnesscoachingd fitnessintelligenced activityawardsd activitysharingd
  photoanalysisd photosface mediaanalysisd mediaanalysisd.service medialibraryd assetsd assetsd.nebulad newsd weatherd Maps.mapssyncd Maps.mapspushd Maps.geocorrectiond maps.destinationd MapKit.SnapshotService jetpackassetd tipsd gamesaved
  identityservicesd ids_simd imautomatichistorydeletionagent imcore.imtransferagent imdpersistence.IMDPersistenceAgent facetimemessagestored rapportd companiond carkitd wcd tvremoted findmy.findmylocated SafariBookmarksSyncAgent webkit.webpushd
  ap.adprivacyd ap.promotedcontentd rtcreportingd geoanalyticsd triald feedbackd followupd remotemanagementd RemoteManagementAgent StatusKitAgent`.split(/\s+/);

let phone, list, which = ''; const away = () => { for (const what of ['shutdown', 'delete']) try { if (phone) simctl(what, phone); } catch { /* it was not running */ } for (const p of [home, list]) if (p) fs.rmSync(p, { recursive: true, force: true }); };
// It gets the iOS that belongs to this Xcode, if that is here. Otherwise it gets the newest one, which an older Xcode may not get on with.
const create = () => { const ios = arg('ios') ?? execFileSync('xcrun', ['--sdk', 'iphonesimulator', '--show-sdk-version'], { encoding: 'utf8' }).trim(), known = JSON.parse(simctl('list', 'runtimes', '-j')).runtimes.find(r => r.platform === 'iOS' && r.isAvailable && `${r.version}.`.startsWith(`${ios}.`)); if (arg('ios') && !known) throw new Error(`iOS ${ios} is not on this Mac`);
  phone = simctl('create', 'Salt and Solder check', device, ...(known ? [known.identifier] : [])); which = known ? ` with iOS ${known.version}` : ''; list = `/private/var/tmp/com.apple.CoreSimulator.SimDevice.${phone}`; // the phone reads its list there when it starts
  fs.mkdirSync(list, { recursive: true, mode: 0o700 }); fs.writeFileSync(`${list}/disabled.plist`, `<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict>${without.map(n => `<key>com.apple.${n}</key><true/>`).join('')}</dict></plist>`); };
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { away(); process.exit(1); });

let all = '', good = 0; const line = l => { if (/^PASS /.test(l)) good++; if (/^(PASS|FAIL) /.test(l)) console.log(`${at()}  ${l.trim()}`); else if (/error:|^\*\* |^Testing failed/.test(l)) say(l.trim().slice(0, 300)); };
const run = (cmd, args, limit) => new Promise(done => { const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }), late = setTimeout(() => { say(`still not done after ${limit} s, so this is where it stops`); p.kill('SIGKILL'); }, limit * 1000);
  for (const from of [p.stdout, p.stderr]) { let rest = ''; from.setEncoding('utf8').on('data', d => { all += d; const lines = (rest + d).split('\n'); rest = lines.pop(); lines.forEach(line); }).on('end', () => line(rest)); }
  p.on('close', code => { clearTimeout(late); done(code); }); p.on('error', e => { clearTimeout(late); say(e.message); done(1); }); });
const xcode = (what, where, limit, ...more) => run('xcodebuild', [what, '-project', 'ios/SaltAndSolder.xcodeproj', '-scheme', 'SaltAndSolder', '-configuration', 'Release', '-destination', where, '-derivedDataPath', home, ...more], limit);

// One thing after the other: a phone that is just starting keeps a small Mac busy for minutes, and building beside it takes far longer.
let code = await xcode('build-for-testing', 'generic/platform=iOS Simulator', 300);
if (!code) try { create(); code = await run('xcrun', ['simctl', 'bootstatus', phone, '-b'], 300); say(code ? `the ${device} did not start` : `the ${device}${which} is up`); } catch (e) { code = 1; say(`no ${device} to play on: ${String(e.stderr || e.message).trim().split('\n').pop()}`); }
if (!code) code = await xcode('test-without-building', `platform=iOS Simulator,id=${phone}`, 600, '-resultBundlePath', `${out}/result.xcresult`, '-collect-test-diagnostics', 'never');
fs.writeFileSync(`${out}/xcodebuild.txt`, all); away();
const ok = code === 0 && good > 0 && /\*\* TEST EXECUTE SUCCEEDED \*\*/.test(all); // never pass because nothing ran
const last = all.split('\n').filter(l => /^ +t = |rror/.test(l)).slice(-25); if (!ok && last.length) console.log(`What the test did last:\n${last.join('\n')}`);
console.log(ok ? `all ${good} passed on ${device}${which} in ${at().trim()}` : `failed on ${device}${which} after ${good} good checks, ${at().trim()}. ${fs.existsSync(`${out}/result.xcresult`) ? `Pictures are in ${out}/result.xcresult (open it in Xcode), everything` : 'Everything'} Xcode said is in ${out}/xcodebuild.txt`); process.exit(ok ? 0 : 1);
