// Standalone content data: Reference tab (symbols & sizes)
// Loaded as a plain script (globals).

window.REF = {
  // svg: a path on a 24×24 grid; solid: filled in, not just outlined.
  // Knit symbols follow the Japanese convention (| knit, — purl); Western charts leave knit blank.
  symbols: {
    crochet: [
      {svg:'M12 5A7 7 0 1 1 12 19A7 7 0 0 1 12 5Z', nameZh:'鎖針', nameEn:'Chain', abbr:'ch', equivZh:'空針 yo', equivEn:'Yarn Over (yo)'},
      {svg:'M6 6L18 18M18 6L6 18', nameZh:'短針', nameEn:'Single Crochet', abbr:'sc / dc(UK)', equivZh:'下針 k', equivEn:'Knit (k)'},
      {svg:'M5 5H19M12 5V20', nameZh:'中長針', nameEn:'Half Double', abbr:'hdc / htr(UK)', equivZh:'—', equivEn:'—'},
      {svg:'M6 3h12M12 3v18M9 10l6 4', nameZh:'長針', nameEn:'Double Crochet', abbr:'dc / tr(UK)', equivZh:'掛針+下針 yo+k', equivEn:'yo+knit (yo+k)'},
      {svg:'M4 4l8 16 8-16M5 13l5-2.5M19 13l-5-2.5', nameZh:'加針', nameEn:'Increase', abbr:'inc', equivZh:'加針 M1/kfb', equivEn:'Increase (M1/kfb)'},
      {svg:'M4 20l8-16 8 16M5 11l5 2.5M19 11l-5 2.5', nameZh:'減針', nameEn:'Decrease', abbr:'sc2tog', equivZh:'減針 k2tog/ssk', equivEn:'Decrease (k2tog/ssk)'},
      {svg:'M12 8.5A3.5 3.5 0 1 1 12 15.5A3.5 3.5 0 0 1 12 8.5Z', solid:true, nameZh:'引拔針', nameEn:'Slip Stitch', abbr:'sl st', equivZh:'滑針 sl', equivEn:'Slip (sl)'},
    ],
    knit: [
      {svg:'M12 4V20', nameZh:'下針', nameEn:'Knit', abbr:'k', equiv:'sc'},
      {svg:'M4 12H20', nameZh:'上針', nameEn:'Purl', abbr:'p', equiv:'BLO sc'},
      {svg:'M12 5A7 7 0 1 1 12 19A7 7 0 0 1 12 5Z', nameZh:'掛針', nameEn:'Yarn Over', abbr:'yo', equiv:'ch'},
      {svg:'M2 5l20 14M2 19l7-5M15 10l7-5', nameZh:'左麻花', nameEn:'Left Cable', abbr:'LC', equiv:'FP st'},
      {svg:'M18 4L6 20', nameZh:'右減針', nameEn:'K2tog', abbr:'k2tog', equiv:'sc2tog'},
      {svg:'M6 4L18 20', nameZh:'左減針', nameEn:'SSK', abbr:'ssk', equiv:'sc2tog'},
    ],
    ukUs: [
      {us:'Single Crochet', uk:'Double Crochet', abbr:'sc'},
      {us:'Half Double', uk:'Half Treble', abbr:'hdc'},
      {us:'Double Crochet', uk:'Treble Crochet', abbr:'dc'},
      {us:'Treble', uk:'Double Treble', abbr:'tr'},
      {us:'Gauge', uk:'Tension', abbr:'—'},
      {us:'Yarn Over', uk:'Yarn Round Hook', abbr:'yo'},
    ],
  },
  sizes: {
    // jp ranges: that mm size falls between two Japanese hooks.
    hooks: [
      {mm:'2.25', us:'B/1', jp:'3/0', yarnTag:'Lace'},
      {mm:'2.75', us:'C/2', jp:'4/0–5/0', yarnTag:'Sport'},
      {mm:'3.25', us:'D/3', jp:'5/0–6/0', yarnTag:'DK'},
      {mm:'3.75', us:'F/5', jp:'6/0–7/0', yarnTag:'DK'},
      {mm:'4.0', us:'G/6', jp:'7/0', yarnTag:'Worsted'},
      {mm:'5.0', us:'H/8', jp:'8/0', yarnTag:'Bulky'},
      {mm:'6.0', us:'J/10', jp:'10/0', yarnTag:'Super Bulky'},
      {mm:'10.0', us:'N/15', jp:'Jumbo', yarnTag:'Jumbo'},
    ],
    needles: [
      {mm:'2.25', us:'1', uk:'13', yarnTag:'Fingering'},
      {mm:'3.25', us:'3', uk:'10', yarnTag:'DK'},
      {mm:'4.0', us:'6', uk:'8', yarnTag:'Worsted'},
      {mm:'4.5', us:'7', uk:'7', yarnTag:'Worsted'},
      {mm:'5.0', us:'8', uk:'6', yarnTag:'Bulky'},
      {mm:'6.0', us:'10', uk:'4', yarnTag:'Super Bulky'},
      {mm:'8.0', us:'11', uk:'0', yarnTag:'Jumbo'},
    ],
  }
};

