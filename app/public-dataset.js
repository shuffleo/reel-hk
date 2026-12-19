import { labFile, labRequest } from "./dataset-api";
import { makeLocalCollection } from "./local-dataset";

export async function loadPublication(id, taxonomy, signal) {
  const path = "/publications/" + id;
  const publication = await labRequest(path, { signal });
  if (!Array.isArray(publication.items) || !publication.items.length) throw new Error("Empty publication");
  const thumbnails = await Promise.all(publication.items.map((item, index) =>
    labFile(path + "/media/" + index + "/thumbnail", item.id + ".jpg", null, signal, "image/jpeg")));
  const collection = await makeLocalCollection(
    thumbnails, publication.items, taxonomy, null, null, signal, {
      publication, idPrefix: "pub-" + id,
    },
  );
  if (!collection.videos?.length) throw new Error("No available publication media");
  return collection;
}
