import React from "react";

const links = {
  "Mixed Initiative": "https://mixedinitiative.com/",
  Kongcept: "https://www.kongcept852.com/",
};

export default function OrganiserLinks({ text }) {
  return text.split(/(Mixed Initiative|Kongcept)/g).map((part, index) =>
    links[part] ? <a key={index} href={links[part]}>{part}</a> : part,
  );
}
