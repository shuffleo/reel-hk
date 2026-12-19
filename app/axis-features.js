const wholeFrame = {
  IP_BrtMed: 'brightness',
  IP_SatMed: 'saturation',
  IP_HueMean: 'hue',
  IP_BrtStd: 'brightnessSpread',
  IP_SatStd: 'saturationSpread',
  IP_HueStd: 'hueSpread',
  IP_BrtEnt: 'brightnessEntropy',
  IP_HueEnt: 'hueEntropy',
  IP_EdgeDen: 'edgeDensity',
  IP_PctHor: 'horizontal',
  IP_PctVer: 'vertical',
  IP_PctDia: 'diagonal',
  IP_DomAng: 'angle',
  IP_LocCon: 'contrast',
  IP_AspRat: 'aspect',
  IP_RMean: 'red',
  IP_GMean: 'green',
  IP_BMean: 'blue',
};

export function axisFeature(id, t) {
  const key = wholeFrame[id];
  if (key) {
    return {
      label: t('axis.' + key),
      description: t('axis.d.' + key),
      group: 'overall',
    };
  }
  const region = /^IP_G([TMB][LCR])_(Brt|Sat|Hue)$/.exec(id);
  if (region) {
    const feature = t(
      'axis.' + { Brt: 'brightness', Sat: 'saturation', Hue: 'hue' }[region[2]],
    );
    const name = t('axis.region.' + region[1]);
    return {
      label: t('axis.region', { feature, region: name }),
      description: t('axis.d.region', { region: name }),
      group: 'regions',
    };
  }
  const histogram = /^IP_(Gry|Sat)H(\d{2})$/.exec(id);
  if (histogram) {
    const kind = histogram[1] === 'Gry' ? 'gray' : 'sat';
    return {
      label: t('axis.band.' + kind, { band: Number(histogram[2]) + 1 }),
      description: t('axis.d.band.' + kind),
      group: 'histogram',
    };
  }
  return {
    label: id.replace(/^IP_/, ''),
    description: t('axis.d.generic'),
    group: 'overall',
  };
}
