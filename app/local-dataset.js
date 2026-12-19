
const size = 64;
const cutoff = 0.065;
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
const limit = 900;
const imageExtension = /\.(jpe?g|png|webp)$/i;

function waitForFrame(video, src) {
  return new Promise((resolve, reject) => {
    const finish = (error) => {
      clearTimeout(timeout);
      video.onloadeddata = video.onerror = null;
      if (error) reject(error);
      else resolve();
    };
    const timeout = setTimeout(() => finish(new Error("decode timeout")), 8000);
    video.onloadeddata = () => finish();
    video.onerror = () => finish(new Error("unsupported video"));
    video.src = src;
  });
}

function grayscale(data, i) {
  return (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
}

function frameFeatures(context, width, height) {
  const { data } = context.getImageData(0, 0, size, size);
  const total = size * size;
  const light = new Array(total);
  const saturation = new Array(total);
  const rgb = [0, 0, 0];
  let horizontal = 0;
  let vertical = 0;
  let contrast = 0;
  for (let i = 0; i < total; i++) {
    const offset = i * 4;
    const r = data[offset] / 255, g = data[offset + 1] / 255, b = data[offset + 2] / 255;
    const max = Math.max(r, g, b);
    saturation[i] = max ? (max - Math.min(r, g, b)) / max : 0;
    light[i] = grayscale(data, offset);
    rgb[0] += r;
    rgb[1] += g;
    rgb[2] += b;
    if (i % size && i >= size) {
      const dx = Math.abs(light[i] - light[i - 1]);
      const dy = Math.abs(light[i] - light[i - size]);
      contrast += dx + dy;
      if (Math.max(dx, dy) >= cutoff) {
        if (dx > dy) vertical++;
        else horizontal++;
      }
    }
  }
  const median = (values) => values.sort((a, b) => a - b)[total / 2];
  return {
    IP_BrtMed: median(light),
    IP_SatMed: median(saturation),
    IP_PctVer: vertical / Math.max(1, horizontal + vertical),
    IP_PctHor: horizontal / Math.max(1, horizontal + vertical),
    IP_EdgeDen: (horizontal + vertical) / ((size - 1) ** 2),
    IP_LocCon: contrast / (2 * (size - 1) ** 2),
    IP_AspRat: width / height,
    IP_RMean: rgb[0] / total,
    IP_GMean: rgb[1] / total,
    IP_BMean: rgb[2] / total,
  };
}

async function readMedia(file, objectUrl) {
  const still = imageExtension.test(file.name);
  let video, frame;
  try {
    if (still) frame = await createImageBitmap(file, { imageOrientation: "from-image" });
    else {
      video = document.createElement("video");
      video.preload = "auto";
      video.muted = video.playsInline = true;
      await waitForFrame(video, objectUrl);
      frame = video;
    }
    const width = video?.videoWidth ?? frame.width;
    const height = video?.videoHeight ?? frame.height;
    if (!width || !height) throw new Error("empty frame");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(frame, 0, 0, size, size);
    const pixelFeatures = frameFeatures(context, width, height);
    const scale = Math.min(1, limit / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    context.drawImage(frame, 0, 0, canvas.width, canvas.height);
    const thumbnail = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.86));
    if (!thumbnail) throw new Error("empty thumbnail");
    return {
      pixelFeatures,
      thumbnail,
      durationSeconds: Number.isFinite(video?.duration) ? video.duration : null,
      still,
    };
  } finally {
    if (video) {
      video.removeAttribute("src");
      video.load();
    } else frame?.close();
  }
}

function termsFor(metadata, model, fallback) {
  const inputs = [
    ...metadata.split(/[,，\n]+/),
    ...(model?.tags ?? []).map(({text}) => text),
    ...(model?.detectedObjects ?? []),
    ...(model?.scenes ?? []).slice(0, 1).map(({text}) => text.replaceAll("_", " ")),
  ];
  const terms = [...new Set(inputs.map((value) => value.normalize("NFC").trim()).filter(Boolean))];
  return (terms.length ? terms : [fallback]).slice(0, 6).map((term) => Array.from(term).slice(0, 44).join(""));
}

function common(a, b) {
  const other = new Set(b);
  const overlap = a.filter((value) => other.has(value)).length;
  return overlap / Math.max(1, a.length + b.length - overlap);
}

function edgesFor(nodes, score) {
  return nodes.flatMap((a, index) => nodes.slice(index + 1).flatMap((b) => {
    const similarity = score(a, b);
    return similarity > 0 ? [{ sourceId: a.id, targetId: b.id, similarity }] : [];
  }));
}

const featureKeys = ["IP_RMean", "IP_GMean", "IP_BMean", "IP_SatMed", "IP_EdgeDen", "IP_LocCon"];
function colourSimilarity(a, b) {
  const square = featureKeys.reduce((sum, key) => sum + (a.pixelFeatures[key] - b.pixelFeatures[key]) ** 2, 0);
  return 1 - Math.min(1, Math.sqrt(square / featureKeys.length) * 1.5);
}

function relativeCoordinates(videos) {
  const values = ["IP_BrtMed", "IP_SatMed"].map((key) => {
    const raw = videos.map(({pixelFeatures}) => pixelFeatures[key]);
    return {raw, min: Math.min(...raw), range: Math.max(...raw) - Math.min(...raw)};
  });
  for (const [i, video] of videos.entries()) {
    const jitter = i * goldenAngle;
    const center = values.map(({ raw, min, range }, axis) =>
      ((range > 1e-6 ? (raw[i] - min) / range : 0.5) - 0.5) * 420 +
      (axis === 0 ? Math.cos(jitter) : Math.sin(jitter)) * 11,
    );
    video.coordinates2d = center;
    video.coordinatesPixel2d = center;
    const features = video.pixelFeatures;
    video.coordinates = [features.IP_BrtMed, features.IP_SatMed, features.IP_EdgeDen]
      .map((value) => (value - .5) * 420);
    video.coordinatesPixel = video.coordinates;
  }
}

export async function makeLocalCollection(files, metadata, taxonomy, report, onProgress, signal, options = {}) {
  const session = options.idPrefix ?? "local" + (crypto.randomUUID?.().replaceAll("-", "") ?? Date.now().toString(36));
  const urls = new Set();
  const urlFor = (blob) => {
    const url = URL.createObjectURL(blob);
    urls.add(url);
    return url;
  };
  const release = () => urls.forEach((url) => URL.revokeObjectURL(url));
  const videos = [], skipped = [];
  const catalog = new Map();
  try {
    for (const [index, file] of files.entries()) {
      signal?.throwIfAborted();
      const original = urlFor(file);
      let media;
      try {
        media = await readMedia(file, original);
      } catch {
        skipped.push(file.name);
      }
      signal?.throwIfAborted();
      if (media) {
        const row = metadata[index];
        const group = row.group;
        const title = options.publication?.items[index].title ?? file.name.replace(/\.[^.]+$/, "");
        const category = `${group} ${taxonomy[group].nameZh}`;
        const fromModel = report?.files[index]?.name === file.name ? report.files[index] : null;
        const terms = termsFor(row.terms, fromModel, title);
        const id = `${session}v${index}`;
        const publicationId = options.publication?.id;
        const publicVideo = options.publication?.items[index].video;
        const videoPath = publicVideo
          ? `/api/lab/publications/${publicationId}/media/${index}/video`
          : media.still ? null : original;
        videos.push({
          id, title, source: row.source, categories: [category], category,
          categoryCode: group, categoryCodes: [group], label: terms[0], labels: terms, tags: terms,
          thumbnailPath: urlFor(media.thumbnail), videoPath, publicationId,
          durationSeconds: publicVideo ? undefined : media.durationSeconds, pixelFeatures: media.pixelFeatures,
        });
        for (const term of terms) {
          const key = group + "\n" + term;
          if (!catalog.has(key)) catalog.set(key, {
            id: `${session}l${catalog.size}`, publicationId, text: term, category, categoryCode: group,
            matchingVideoIds: [], provenance: ["human"],
          });
          catalog.get(key).matchingVideoIds.push(id);
        }
      }
      if (!media || media.still) {
        URL.revokeObjectURL(original);
        urls.delete(original);
      }
      onProgress?.(index + 1);
    }
    if (!videos.length) return { skipped, release };
    relativeCoordinates(videos);
    const labels = [...catalog.values()];
    for (const [i, label] of labels.entries()) {
      const center = [0, 0];
      label.coordinates = [0, 0, 0];
      for (const row of videos.filter(({id}) => label.matchingVideoIds.includes(id))) {
        center[0] += row.coordinates2d[0] / label.matchingVideoIds.length;
        center[1] += row.coordinates2d[1] / label.matchingVideoIds.length;
        for (let axis = 0; axis < 3; axis++) {
          label.coordinates[axis] += row.coordinates[axis] / label.matchingVideoIds.length;
        }
      }
      label.coordinates2d = [center[0] + Math.cos(i * goldenAngle) * 35, center[1] + Math.sin(i * goldenAngle) * 35];
      label.matchingVideoCount = label.matchingVideoIds.length;
    }
    return {
      local: true, videos, labels, skipped, release,
      publicationId: options.publication?.id, title: options.publication?.title,
      taxonomy: Object.fromEntries(Object.entries(taxonomy).map(([code, names]) => [
        code, { ...names, labels: [...new Set(labels.filter((item) => item.categoryCode === code).map(({text}) => text))] },
      ])),
      axes: Object.keys(videos[0].pixelFeatures),
      edges: {
        video: edgesFor(videos, (a, b) => colourSimilarity(a, b) * 0.68 + common(a.labels, b.labels) * 0.32),
        "video-pixel": edgesFor(videos, colourSimilarity),
        label: edgesFor(labels, (a, b) => common(a.matchingVideoIds, b.matchingVideoIds)),
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
