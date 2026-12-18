#!/bin/sh
set -eu
# Isolated images, no production volumes or published ports.
docker compose config --quiet
docker build -f Dockerfile.index -t ziwei-index:test .
docker run --rm ziwei-index:test --help
docker build -t ziwei-web:test .
instance=$(docker run -d --rm ziwei-web:test)
trap 'docker stop "$instance" >/dev/null 2>&1 || true' EXIT
docker exec "$instance" node -e '
(async()=>{
  const url="http://127.0.0.1:3000";
  for(let n=0;n<30;n++){
    try{if((await fetch(url+"/chart")).ok)break}catch{}
    await new Promise(resolve=>setTimeout(resolve,1000))
  }
  for(const path of ["/offline","/offline-sw.js","/manifest.webmanifest"]){
    if(!(await fetch(url+path)).ok)throw Error(path)
  }
  const res=await fetch(url+"/api/reading",{method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({birthInfo:{year:1984,month:2,day:2,hour:0,gender:"male"}})})
  if(!res.ok||!(await res.json()).text)throw Error("reading")
})()'
