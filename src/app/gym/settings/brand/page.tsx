import { requireStaff } from "@/lib/auth/context";
import { brandById } from "@/lib/brand";
import { gymHostLabel, rootDomain } from "@/lib/brand/host";
import { BrandForm } from "./brand-form";

export const metadata = { title: "Brand" };

export default async function BrandPage() {
  const ctx = await requireStaff("owner");
  const brand = (await brandById(ctx.gym.id))!;
  return (
    <BrandForm
      gymName={brand.name}
      initial={{ displayName: brand.shortName === brand.name ? "" : brand.shortName, brandColor: brand.color ?? "" }}
      logo={{ url: brand.logoUrl, tone: brand.logoTone }}
      address={gymHostLabel(brand.slug)}
      addressLive={Boolean(rootDomain())}
    />
  );
}
