import React from "react";
import {
  Film, Clapperboard, Video, Palette, SwatchBook, Pipette, Tags, Tag, WholeWord,
  Grid2X2, LayoutGrid, Grid3X3, Orbit, Globe2, Earth, Network, Waypoints, GitFork,
  Folders, Layers, Library, ChartScatter, Axis3D, ChartNoAxesCombined,
  ListFilter, SlidersHorizontal, Funnel, NotebookPen, StickyNote, BookOpenText,
  Info, CircleHelp, BookOpen, Ellipsis, Menu, Grip,
} from "lucide-react";

export const choices = {
  video: { Film, Clapperboard, Video },
  pixel: { SwatchBook, Palette, Pipette },
  label: { Tags, Tag, WholeWord },
  grid: { LayoutGrid, Grid2X2, Grid3X3 },
  globe: { Orbit, Globe2, Earth },
  similarity: { Waypoints, Network, GitFork },
  beams: { Folders, Layers, Library },
  xy: { ChartScatter, Axis3D, ChartNoAxesCombined },
  Filter: { ListFilter, SlidersHorizontal, Funnel },
  Notes: { NotebookPen, StickyNote, BookOpenText },
  About: { Info, CircleHelp, BookOpen },
  more: { Ellipsis, Menu, Grip },
};
export const iconDefaults = Object.fromEntries(Object.entries(choices).map(
  ([key, options]) => ["icon_"+key, Object.keys(options)[0]]
));
export function resolveIcons(settings) {
  return Object.fromEntries(Object.entries(choices).map(([key, options]) => [
    key, options[settings["icon_"+key]] ?? Object.values(options)[0],
  ]));
}
export const ToolbarIcons = React.createContext(resolveIcons(iconDefaults));
