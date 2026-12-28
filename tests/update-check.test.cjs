const test=require('node:test');
const assert=require('node:assert/strict');
const {createUpdateCheck}=require('../server/update-check.cjs');

test('Version check selects the newest valid release and its matching Docker archive',async()=>{
  const asset=name=>({name,state:'uploaded'});
  const arm='amt-studio-0.10.0-linux-arm64.tar.gz';
  const amd='amt-studio-0.10.0-linux-amd64.tar.gz';
  const releases=[
    {tag_name:'v99.0.0',draft:true},
    {tag_name:'v0.9.0'},
    {tag_name:'invalid'},
    {tag_name:'v0.10.0',prerelease:true,assets:[asset(arm),asset(arm+'.sha256'),asset(amd)]},
  ];
  let requests=0;
  const fetchReleases=async(url,options)=>{
    requests++;
    assert.equal(url,'https://api.github.com/repos/LyriC-spec/amt-studio/releases?per_page=20');
    assert.equal(options.redirect,'error');
    return {ok:true,json:async()=>releases};
  };
  const armCheck=createUpdateCheck(fetchReleases,'arm64');
  const [a,b]=await Promise.all([armCheck(),armCheck()]);
  assert.deepEqual(a,b);
  assert.equal((await armCheck()).available,'0.10.0');
  assert.equal(requests,1);
  assert.ok(a.hasUpdate&&a.preview);
  assert.ok(a.download.endsWith('/'+arm));
  assert.ok(a.checksum.endsWith('/'+arm+'.sha256'));

  const x64=await createUpdateCheck(fetchReleases,'x64')();
  assert.equal(x64.platform,'amd64');
  assert.equal(x64.download,null);
  assert.equal(x64.checksum,null);
  assert.ok(x64.release.endsWith('/tag/v0.10.0'));
});
