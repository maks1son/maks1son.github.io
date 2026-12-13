import { clamp } from './renderer-geometry.js';

// Pale mineral ground lets the app's blue keep its meaning: the current
// object, not every paved surface. Day and night are independent palettes.
const day = {
  ground:'#f2f0e9', residential:'#ebebe4', block:'#e8e8e0', industrial:'#e3e3e3',
  forest:'#a8cfb3', park:'#bcdcb6', grass:'#d2e4bd', scrub:'#a3c8a9',
  water:'#78c3e6', waterEdge:'#58acd6', waterLabel:'#144767',
  pitch:'#a4d2c3', pitchEdge:'#6eae9d', playground:'#f0d7b3', playgroundEdge:'#d3ae7d',
  parking:'#d3d9db', parkingEdge:'#aebbc2', parkingInk:'#50667c',
  way:'#ffffff', major:'#fff3d4', casing:'#b7bec2', arterial:'#c2a678',
  drive:'#fefdf9', driveEdge:'#b9bdbb', track:'#fffdf0', trackEdge:'#a3b09e',
  railway:'#8997a4', district:'#607d92', exterior:'transparent',
  footprint:'#c6c7c6', roofEdge:'#8f979b', roof:'#d4d7d6', rim:'#fffdf8',
  roofRetail:'#dcd5cd', roofIndustry:'#c3cdd0',
  wall:['#939fa9','#b4b9ba','#d2d1cb'], soffit:'#26395032', window:'#32506b80',
  section:'#30415436', shade:'#23374e2e', contact:'#293b4b27', penumbra:'#293b4b21',
  leaf:'#639a73', leafShade:'#44795c', leafLight:'#a3c889', bark:'#79695a', glass:'#508aac5b',
  road:'#354357', majorLabel:'#29394d', districtLabel:'#203956', house:'#25384f',
  halo:'#fffefbea', waterHalo:'#cbeffdde', districtHalo:'#fffefbf2', poi:'#295783', soft:'#e7effe', area:'#235cde28',
  shadow:'#172e4d22', stroke:'#abbacf',
};

const night = {
  ground:'#162130', residential:'#1c2a39', block:'#1f2c3a', industrial:'#242f40',
  forest:'#153c36', park:'#234b40', grass:'#2e493e', scrub:'#255046',
  water:'#0d4969', waterEdge:'#2b7096', waterLabel:'#b6e4ff',
  pitch:'#2c554f', pitchEdge:'#46786f', playground:'#594d45', playgroundEdge:'#856f59',
  parking:'#2d4051', parkingEdge:'#456077', parkingInk:'#a3bdd4',
  way:'#4b647c', major:'#736f74', casing:'#192536', arterial:'#292c3c',
  drive:'#41586f', driveEdge:'#25384a', track:'#55726a', trackEdge:'#223c41',
  railway:'#5c7385', district:'#8fa7bf', exterior:'transparent',
  footprint:'#3c5168', roofEdge:'#64788d', roof:'#485d74', rim:'#8397a7',
  roofRetail:'#555e6d', roofIndustry:'#475d71',
  wall:['#243649','#314459','#3c5269'], soffit:'#09152880', window:'#adcee963',
  section:'#091c314d', shade:'#03091574', contact:'#02081659', penumbra:'#02061155',
  leaf:'#2c624b', leafShade:'#14382f', leafLight:'#4b7f60', bark:'#685c57', glass:'#709ec479',
  road:'#e0ebf8', majorLabel:'#fffafa', districtLabel:'#edf4ff', house:'#f0f7ff',
  halo:'#112135ed', waterHalo:'#123a55df', districtHalo:'#101e31f2', poi:'#abd0fc', soft:'#233d61', area:'#749ff53d',
  shadow:'#0004', stroke:'#506782',
};

export function mapTheme(element, dark) {
  const prop = getComputedStyle(element);
  const css = (key, fallback) => prop.getPropertyValue('--' + key).trim() || fallback;
  return { ...(dark ? night : day), dark,
    font:css('font-sans', 'system-ui, sans-serif'),
    factor:clamp(parseFloat(css('text-scale','1')) || 1, .8, 1.5),
    card:css('bg-card', dark ? '#141f31' : '#fff'),
    ink:css('text-dark', dark ? '#f3f7ff' : '#121e33'),
    muted:css('text-muted', dark ? '#a4b5cd' : '#596b84'),
    accent:css('primary', dark ? '#91baff' : '#2058d5'),
    action:css('action', dark ? '#2863e6' : '#245fea'),
  };
}
