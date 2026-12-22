const fs=require('node:fs'),path=require('node:path');
const to='../../ui/vendor/markdown';
fs.mkdirSync(to+'/fonts',{recursive:true});
require('esbuild').buildSync({entryPoints:['engine.js'],bundle:true,minify:true,platform:'browser',format:'iife',target:'es2020',outfile:to+'/engine.js'});
const src='node_modules/katex/dist/';
fs.copyFileSync(src+'katex.min.css',to+'/katex.min.css');
for(const f of fs.readdirSync(src+'fonts'))if(f.endsWith('.woff2'))fs.copyFileSync(src+'fonts/'+f,to+'/fonts/'+f);
const deps=Object.keys(require('./package-lock.json').packages).filter(x=>x && !x.includes('esbuild'));
let notices='';
for(const d of deps) {
 if(!fs.existsSync(d))continue;
 const license=fs.readdirSync(d).find(f=>/^(LICENSE|COPYING)(\..*)?$/i.test(f));
 const meta=require(path.resolve(d,'package.json'));
 notices+=[meta.name+' '+meta.version+' '+meta.license,license?fs.readFileSync(d+'/'+license,'utf8'):(meta.author?.name||meta.author||''),''].join('\n')+'\n';
}
fs.writeFileSync(to+'/LICENSES.txt',notices);
