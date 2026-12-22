import type { LineCtaContent } from "~/lib/lineCta";
import membershipBg from "~/assets/images/membership/membership-bg.png";

/**
 * ชำระเงินสำเร็จ's แอดไลน์ banner: one picture at the desktop banner ratio (3:1) at every width, the whole of it the link.
 * Any wording is part of the picture. Also Admin's preview (/admin/content/line).
 */
export function LineBanner(props: { content: LineCtaContent }) {
  return (
    <a href={props.content.link} target="_blank" rel="noopener noreferrer" class="block aspect-[3/1] w-full overflow-hidden rounded-media bg-surface-pink">
      <img src={props.content.image || membershipBg} alt="เพิ่มเพื่อน LINE Charmiss" class="size-full object-cover" />
    </a>
  );
}
