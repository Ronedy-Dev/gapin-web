import type { Metadata } from "next";
import Link from "next/link";
import { replyReview } from "@/app/actions/seller";
import { ReportButton } from "@/components/report-button";
import { ActionForm } from "@/components/seller-forms";
import { field, SellerPage } from "@/components/seller-pages";
import { input, Notice, textLink } from "@/components/ui";
import { t } from "@/i18n";
import { rating, shortDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { reportReasons } from "@/server/catalog";
import type { MyShop } from "@/server/my-shop";

export const metadata: Metadata = { title: "Avis de la boutique – Gapin", robots: { index: false } };

async function Reviews({ shop }: { shop: MyShop }) {
  const supabase = await createClient();
  const [{ data, error }, reasons] = await Promise.all([
    supabase
      .from("reviews")
      .select("id, rating, comment, author_name, created_at, seller_reply, product_id, products(title)")
      .eq("seller_id", shop.id)
      .order("created_at", { ascending: false })
      .limit(100),
    reportReasons(),
  ]);
  if (error) throw new Error("reviews_unavailable");
  const r = t.seller.reviews;
  if (!data.length) return <Notice>{r.none}</Notice>;
  return (
    <div className="flex max-w-[640px] flex-col gap-4">
      {shop.rating_count > 0 && (
        <p className="font-titre text-lg font-semibold">{r.average(rating(shop.rating_avg), shop.rating_count)}</p>
      )}
      <ul className="flex flex-col gap-3">
        {data.map((review) => (
          <li key={review.id} className="rounded-2xl bg-nuage p-4 text-sm leading-normal break-words">
            <h2 className="font-semibold">{t.product.review(review.author_name, review.rating)}</h2>
            <p className="text-ardoise">
              <Link href={`/p/${review.product_id}`} className={textLink}>
                {review.products?.title ?? r.gone}
              </Link>{" "}
              · {shortDate(review.created_at)}
            </p>
            <p className="my-2">{review.comment || t.space.noComment}</p>
            {review.seller_reply ? (
              <p className="border-l-2 border-trait pl-3">
                <span className="font-semibold">{r.yours} : </span>
                {review.seller_reply}
              </p>
            ) : (
              <ActionForm action={replyReview.bind(null, review.id)} submit={r.send}>
                <label className={field}>
                  {r.reply}
                  <textarea
                    name="reply"
                    required
                    minLength={2}
                    maxLength={1000}
                    rows={2}
                    aria-describedby={`aide-${review.id}`}
                    className={`${input} h-auto py-2.5`}
                  />
                </label>
                <p id={`aide-${review.id}`} className="text-ardoise">
                  {r.once}
                </p>
              </ActionForm>
            )}
            <ReportButton
              type="review"
              target={review.id}
              about={r.about(review.products?.title ?? r.gone)}
              text={r.report}
              reasons={reasons}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Page() {
  return <SellerPage title={t.seller.tabs.reviews} tab="reviews" render={(shop) => <Reviews shop={shop} />} />;
}
