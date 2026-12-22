// Optional rebuild with npm ci && npm run build. Runtime is fully local.
import MarkdownIt from 'markdown-it';
import deflist from 'markdown-it-deflist';
import footnote from 'markdown-it-footnote';
import sub from 'markdown-it-sub';
import sup from 'markdown-it-sup';
import mark from 'markdown-it-mark';
import abbr from 'markdown-it-abbr';
import math from '@vscode/markdown-it-katex';
import hljs from 'highlight.js/lib/common';

const md = MarkdownIt({html:false,linkify:true,typographer:false,breaks:false,
  highlight(code,lang) {
    if (!lang || code.length>35000 || !hljs.getLanguage(lang)) return '';
    try {return hljs.highlight(code,{language:lang,ignoreIllegals:true}).value;} catch (_) {return '';}
  }
});
md.use(deflist).use(footnote).use(sub).use(sup).use(mark).use(abbr)
  .use(math.default || math,{trust:false,throwOnError:false,maxExpand:500,maxSize:10});
const esc=md.utils.escapeHtml;
const safeLink=md.validateLink.bind(md);
md.validateLink=url=>safeLink(url) && !/^(?:[^/:?#]+:|\/\/)/i.test(url.replace(/^(?:https?:|mailto:).*/i,''));
md.renderer.rules.image=(tokens,i)=>{
  const t=tokens[i],url=t.attrGet('src')||'',label=esc(t.content);
  if (/^(?:https?:|\/\/)/i.test(url)) {
    return '<a data-remote-image="1" rel="noreferrer noopener" target="_blank" href="'+esc(url)+'">'+(label||esc(url))+'</a>';
  }
  return '<img loading="lazy" src="'+esc(url)+'" alt="'+label+'">';
};
md.renderer.rules.link_open=(tokens,i,opt,env,renderer)=>{
  const t=tokens[i];
  if (!t.attrGet('href')?.startsWith('#')) {t.attrSet('target','_blank');t.attrSet('rel','noopener noreferrer');}
  return renderer.renderToken(tokens,i,opt);
};
md.renderer.rules.table_open=()=>'<div class="md-table-wrap"><table class="md-table">';
md.renderer.rules.table_close=()=>'</table></div>\n';
md.inline.ruler.before('link','quiet_style',(s,silent)=>{
  if(s.src[s.pos]!=='[')return false;
  const m=/^\[([^\]\n]{1,2048})\]\{((?:bg:)?#[a-fA-F0-9]{6}|rtl|ltr)\}/.exec(s.src.slice(s.pos));
  if(!m)return false;
  if (!silent) {
    const t=s.push('quiet_style','span',0);t.content=m[1];t.meta=m[2];
  }
  s.pos+=m[0].length;return true;
});
md.renderer.rules.quiet_style=(tokens,i)=>{
  const t=tokens[i],v=t.meta;
  const attr=/^(rtl|ltr)$/.test(v)?' dir="'+v+'"':' style="'+(v.startsWith('bg:')?'background-color:'+v.slice(3):'color:'+v)+'"';
  return '<bdi data-quiet-style="'+v+'"'+attr+'>'+esc(t.content)+'</bdi>';
};
md.core.ruler.after('inline','quiet_tasks',state=>{
  const ts=state.tokens;
  ts.forEach((tok,i)=>{
    if (tok.type!=='inline'||ts[i-1]?.type!=='paragraph_open'||ts[i-2]?.type!=='list_item_open')return;
    const c=tok.children[0];
    const m=c?.type==='text' && c.content.match(/^\[([ xX])\]\s+/);
    if (!m)return;
    ts[i-2].attrJoin('class','md-task');
    c.content=c.content.slice(m[0].length);
    const check=new state.Token('quiet_check','span',0);
    check.meta={on:m[1]!==' ',line:tok.map[0]};
    tok.children.unshift(check);
  });
});
md.renderer.rules.quiet_check=(ts,i)=>'<span class="md-check" role="checkbox" tabindex="0" contenteditable="false" data-line="'+ts[i].meta.line+'" aria-checked="'+ts[i].meta.on+'"></span>';
for(const type of ['math_inline','math_block']) {
  const renderer=md.renderer.rules[type];
  if (!renderer)continue;
  md.renderer.rules[type]=(ts,i,...args)=>{
    const inline=type==='math_inline',tag=inline?'span':'div';
    const tex=ts[i].content;
    if(tex.length>6000)return '<code>'+esc(tex)+'</code>';
    return '<'+tag+' dir="ltr" data-equation="'+esc(tex)+'" contenteditable="false">'+renderer(ts,i,...args)+'</'+tag+'>';
  };
}
window.QuietMarkdown = source=>{
  const env={}, tokens=md.parse(source,env), blocks=[];
  let locked=!!(env.references || env.abbreviations);
  for (const token of tokens) {
    if (token.type==='footnote_block_open') locked=true;
    if (token.level===0 && token.nesting>=0 && token.map) blocks.push([...token.map]);
  }
  return {html:md.renderer.render(tokens,md.options,env),blocks,locked};
};

