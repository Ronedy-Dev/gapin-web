import { saveProduct } from "@/app/actions/seller";
import { t } from "@/i18n";
import { currencyName } from "@/lib/format";
import { categories } from "@/server/catalog";
import { ActionForm } from "./seller-forms";
import { CategorySelect, field, hint } from "./seller-pages";
import { input } from "./ui";

export type ProductValues = {
  id: string;
  title: string;
  category_id: string;
  price: number | null;
  price_negotiable: boolean;
  condition: string;
  sizes: string[];
  colors: string[];
  description: string | null;
};

export async function ProductForm({ product, currency }: { product?: ProductValues; currency: string }) {
  const p = t.seller.products;
  return (
    <ActionForm action={saveProduct.bind(null, product?.id ?? null)} submit={product ? t.seller.save : p.create}>
      <label className={field}>
        {p.name}
        <input name="title" required minLength={2} maxLength={120} defaultValue={product?.title} className={input} />
      </label>
      <CategorySelect categories={await categories()} value={product?.category_id} />
      <label className={field}>
        {p.price}
        <input
          name="price"
          inputMode="numeric"
          pattern="[0-9 ]*"
          maxLength={11}
          defaultValue={product?.price ?? ""}
          className={input}
        />
        <span className={hint}>{p.priceHint(currencyName(currency))}</span>
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          name="negotiable"
          defaultChecked={product?.price_negotiable}
          className="size-5 accent-bleu"
        />
        {p.negotiable}
      </label>
      <label className={field}>
        {p.condition}
        <select name="condition" defaultValue={product?.condition ?? "new"} className={input}>
          {Object.entries(p.conditions).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
          {product?.condition === "used" && <option value="used">{t.product.conditions.used}</option>}
        </select>
      </label>
      {(["sizes", "colors"] as const).map((name) => (
        <label key={name} className={field}>
          {p[name]}
          <input name={name} maxLength={400} defaultValue={product?.[name].join(", ")} className={input} />
          <span className={hint}>{p.listHint}</span>
        </label>
      ))}
      <label className={field}>
        {p.description}
        <textarea
          name="description"
          rows={4}
          maxLength={2000}
          defaultValue={product?.description ?? ""}
          className={`${input} h-auto py-2.5`}
        />
      </label>
    </ActionForm>
  );
}
