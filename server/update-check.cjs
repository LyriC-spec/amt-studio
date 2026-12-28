const {version:installed}=require('../package.json');

const releasePage='https://github.com/LyriC-spec/amt-studio/releases';
const releasesUrl='https://api.github.com/repos/LyriC-spec/amt-studio/releases?per_page=20';
const parseVersion=tag=>/^v\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(tag)?tag.slice(1).split('.').map(Number):null;
function compare(a,b){
  for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]-b[i]}
  return 0;
}

function createUpdateCheck(fetchReleases=fetch,arch=process.arch){
  let latest,cachedUntil=0,pending;
  async function check(){
    const response=await fetchReleases(releasesUrl,{headers:{Accept:'application/vnd.github+json'},redirect:'error',signal:AbortSignal.timeout(6000)})
      .catch(()=>{throw new Error('Der Server konnte GitHub für die Versionsprüfung nicht erreichen.')});
    if(!response.ok)throw new Error('GitHub antwortet zurzeit nicht auf die Versionsprüfung.');
    const releases=await response.json().catch(()=>null);
    if(!Array.isArray(releases))throw new Error('GitHub hat keine gültige Release-Liste zurückgegeben.');
    const candidates=releases.filter(release=>release&&!release.draft&&typeof release.tag_name==='string'&&parseVersion(release.tag_name));
    candidates.sort((a,b)=>compare(parseVersion(b.tag_name),parseVersion(a.tag_name)));
    const release=candidates[0];
    if(!release)throw new Error('GitHub hat keine passende AMT-Studio-Version gemeldet.');
    const version=release.tag_name.slice(1);
    const platform={x64:'amd64',arm64:'arm64'}[arch];
    const archive=platform?`amt-studio-${version}-linux-${platform}.tar.gz`:null;
    const files=new Set(Array.isArray(release.assets)?release.assets.filter(asset=>asset?.state==='uploaded').map(asset=>asset.name):[]);
    const hasDownloads=archive&&files.has(archive)&&files.has(archive+'.sha256');
    const base=`${releasePage}/download/${release.tag_name}`;
    latest={installed,available:version,hasUpdate:compare(parseVersion(release.tag_name),parseVersion('v'+installed))>0,release:`${releasePage}/tag/${release.tag_name}`,platform,download:hasDownloads?`${base}/${archive}`:null,checksum:hasDownloads?`${base}/${archive}.sha256`:null,preview:release.prerelease===true};
    cachedUntil=Date.now()+10*60*1000;
    return latest;
  }
  return async()=>{
    if(Date.now()<cachedUntil)return latest;
    if(!pending)pending=check().finally(()=>{pending=null});
    return pending;
  };
}
module.exports={createUpdateCheck};
