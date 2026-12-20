import { ProductPreview } from "@/components/marketing/product-preview";
import { SectionHeading } from "@/components/marketing/section-heading";

/** One frame for the second half of the promise: bulk changes you preview, confirm and can undo. */
export function ChangesShowcase() {
  return (
    <section id="changes" aria-labelledby="changes-heading" className="sp-page scroll-mt-16 border-b border-border">
      <div className="mx-auto w-full max-w-6xl sp-frame px-4 sm:px-6">
        <SectionHeading
          id="changes-heading"
          title="Change many rows in one sentence."
          tail="Preview first, undo any time."
        />
        <div className="mt-6">
          <ProductPreview />
        </div>
      </div>
    </section>
  );
}
