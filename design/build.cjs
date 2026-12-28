// Regenerate three independent, offline-friendly design pages with Node.js.
const fs=require('node:fs'),path=require('node:path')
const base=__dirname
const load=name=>fs.readFileSync(path.join(base,'source',name),'utf8').replace(/^\uFEFF/,'')
const uri=(file,type)=>'data:image/'+type+';base64,'+fs.readFileSync(path.join(base,'source/assets',file)).toString('base64')
const mark=uri('mark.svg','svg+xml'), lake=uri('lake.webp','webp')
const output=(filename,html)=>fs.writeFileSync(path.join(base,filename+'.html'),html.replaceAll('assets/mark.svg',mark).replaceAll('assets/lake.webp',lake))
const theme=load('theme.css')+'\n'+load('access.css')
const icons=load('icons.js').replace('export function icon','function icon')
const shell=(title,body,script)=>`<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Make My Marriage</title><meta name="theme-color" content="#faf9f3"><link rel="icon" href="assets/mark.svg">
<style>${theme}</style></head><body>${body}
<script>
'use strict'
${icons}
${load('identity.js')}
${script}
</script></body></html>`
output('Home',load('home.html'))
output('Login',shell('Sign in',load('login.html'),load('login.js')))
const seed=JSON.parse(fs.readFileSync(path.join(base,'../data/seed.json'),'utf8'))
const js=[load('planner.js'),load('adapter.js'),'const example='+JSON.stringify(seed).replaceAll('<','\\u003c'),load('flow.js')].join('\n')
output('Dashboard',shell('Wedding dashboard','<div id="app"></div><dialog id="teamPanel" aria-labelledby="teamTitle"></dialog>',js))
console.log('Ready: Home.html, Login.html and Dashboard.html')

