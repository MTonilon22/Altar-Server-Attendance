import React from "react";

export const Avatar = ({ src }) => src ? <img className="avatar" src={src} alt="" /> : (
  <svg className="avatar" viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="14" r="8" /><path d="M5 37c0-10 7-14 15-14s15 4 15 14z" />
  </svg>
);

// crops to a square and shrinks, so the saved photo stays small
export async function shrink(file) {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 240;
  canvas.getContext("2d").drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 240, 240);
  return canvas.toDataURL("image/jpeg", 0.82);
}
