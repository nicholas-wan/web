// Add the motion details to both layouts at generation time. Keep each
// overlay in the coordinate system of the artwork it follows.
module.exports = function details(svg, scene, phone) {
  const suffix = phone ? 'm-' : '';
  function insert(before, markup) {
    if (!svg.includes(before)) throw new Error(scene + ' missing ' + before);
    svg = svg.replace(before, markup + before);
  }

  if (scene === 'shopee') {
    // The prediction returns to the product's Specifications row.
    insert(`<g class="sp-${suffix}crop"`, '<g class="sp-complete"><circle cx="109" cy="139" r="5" fill="#dc4124"/><path d="M106.6 139l1.6 1.6 3.2-3.4" stroke="white" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></g>');
    const [x,y,w,h,dy] = phone ? [39,262,164,18,20] : [280,49,76,12,13];
    for (let i = 0; i < 4; i++) {
      const row = `<g class="sp-${suffix}row sp-${suffix}row-${i+1}">`;
      insert(row, `<rect class="sp-write" style="--at:${5950+i*130}ms" x="${x}" y="${y+i*dy}" width="${w}" height="${h}" rx="2"/>`);
    }
  }

  if (scene === 'league') {
    const labels = ['Photo', 'Bio', 'Interests'].map((text, i) =>
      `<text x="122" y="${43+i*24}" style="--at:${400+i*700}ms">${text}</text>`);
    insert('<g fill="#7c9c92">', '<g class="lg-keys">' + labels.join('') + '</g>');
    // Each pass stays within its part of the profile.
    const beams = [[24,58],[88,22],[114,14]].map(([top,depth],i) =>
      `<path d="M19 ${top}h62" style="--at:${330+i*700}ms;--depth:${depth}px"/>`);
    insert(`<g class="lg-${suffix}badge">`, '<g class="lg-beams">' + beams.join('') + '</g>');
    const ticks = Array.from({length: 13}, (_,i) =>
      `<path transform="rotate(${i*15} 300 74)" d="M273 74h${i%3 ? 2 : 5}"/>`);
    insert(`<path class="lg-${suffix}needle"`, '<g class="lg-ticks">' + ticks.join('') + '</g>');
  }

  if (scene === 'league-ab') {
    // Start on the two phones. On desktop the pair makes room for the
    // plot just as users begin to reach the lanes.
    if (!phone) {
      insert('<g class="lgab-people"', '<g class="lgab-pair">');
      insert('<text class="lgab-t"', '</g><g class="lgab-chart">');
      insert('</g><g class="lgab-cap">', '</g>');
    }
    // Chart guides sit behind the curves. Markers ride the existing label
    // transforms, which already track the tip throughout the experiment.
    insert(`<g clip-path="url(#lgab-${suffix}plot)">`, '<path class="lgab-grid" d="M173 46h164M173 70h164M173 94h164"/>');
    for (const arm of ['a', 'b']) {
      const group = `<g class="${phone ? 'lgab-m-' : 'lgab-tx lgab-'}tx-${arm}">`;
      if (!svg.includes(group)) throw new Error('Missing peak ' + arm);
      svg = svg.replace(group, group + `<circle class="lgab-peak lgab-${arm}" cy="${phone ? -69.6 : -72}" r="3.1"/>`);
    }
  }
  return svg;
};
