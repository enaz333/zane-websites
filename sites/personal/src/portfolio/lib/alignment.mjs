// The same additive effect is used by the renderer and the live drag layer.
// Individual translate/scale compose with the underlying authored properties,
// leaving transform, flow metrics and legacy zoom untouched.
export const alignmentRanges = {x: [-2048, 2048], y: [-2048, 2048], scale: [25, 400]};
export const neutralAlignment = {x: 0, y: 0, scale: 100};
export const reviewCategories = ['overlap', 'clipping', 'overflow', 'responsive'];
export const alignmentKeyframes = '@keyframes portfolio-visual-offset{from,to{translate:var(--portfolio-dx) var(--portfolio-dy);scale:var(--portfolio-scale)}}';
export function alignmentProperties({x, y, scale, inline}) {
  // Relative positioning also works on split, non-replaced inline boxes.
  if (inline) return {position:'relative',left:x+'px',top:y+'px'};
  return {
    '--portfolio-dx': x + 'px',
    '--portfolio-dy': y + 'px',
    '--portfolio-scale': String(scale / 100),
    'animation': 'portfolio-visual-offset 1s paused both',
    'animation-composition': 'add'
  };
}
export function validateVisual(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(k => !['x','y','scale','review','inline'].includes(k))) return false;
  for (const [key, [min, max]] of Object.entries(alignmentRanges)) {
    if (!Number.isFinite(value[key]) || value[key] < min || value[key] > max) return false;
  }
  if (Object.hasOwn(value,'inline') && (value.inline !== true || value.scale !== 100)) return false;
  if (!Object.hasOwn(value, 'review')) return true;
  const r = value.review;
  return !!r && Object.keys(r).every(k => ['revision','issues'].includes(k)) &&
    typeof r.revision === 'string' && /^[a-f0-9]{40}$/.test(r.revision) &&
    Array.isArray(r.issues) && r.issues.length > 0 && r.issues.length <= reviewCategories.length &&
    new Set(r.issues).size === r.issues.length && r.issues.every(i => reviewCategories.includes(i));
}

// The queue is a projection of the revision's current validated adjustments.
// No event log, separate write, or executable review payload is needed.
export function visualReviewQueue(model) {
  const records=[];
  for(const owner of [...model.projects,model.opening]){
    const layouts={...owner.elementLayout};
    for(const [id,edit] of Object.entries(owner.editorialEdits??{}))if(edit.layout)layouts[id]=edit.layout;
    for(const [id,layout] of Object.entries(layouts))for(const [device,value] of Object.entries(layout)){
      const visual=value.visual;
      if(visual?.review){
        const {x,y,scale,review}=visual;
        records.push({project:owner.slug??'opening',id,device,x,y,scale,...review});
      }
    }
  }
  return records;
}
