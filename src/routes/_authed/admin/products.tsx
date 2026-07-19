import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Package, Pencil, Plus, Trash2 } from "lucide-react";

import { DashboardShell, EmptyState, PageHeader } from "@/components/dashboard-shell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { createProduct, deleteProduct, updateProduct, type ProductRow } from "@/rpc/store";
import { allProductsQuery } from "@/lib/queries";
import { ADMIN_NAV } from "@/lib/nav";
import { PRODUCTS, PRODUCT_CATEGORY_LIST, formatMoney, type ProductCategory } from "@/lib/domain";
import { useT } from "@/lib/i18n/context";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/admin/products")({
  beforeLoad: ({ context }) => {
    if (!context.user?.isAdmin) throw redirect({ to: "/app" });
    return { user: context.user };
  },
  component: AdminProductsPage,
});

// null = dialog closed; the sentinel below = "create". An existing row = "edit".
type Editing = ProductRow | null;

/**
 * updateProduct replaces the whole row, so both the inline Live/Hidden switch and
 * the editor must forward every field. This turns a stored row (snake_case, nulls)
 * into the camelCase payload the server fn expects.
 */
function toInput(p: ProductRow) {
  return {
    category: p.category,
    name: p.name,
    nameKa: p.name_ka ?? undefined,
    nameRu: p.name_ru ?? undefined,
    description: p.description ?? undefined,
    descriptionKa: p.description_ka ?? undefined,
    descriptionRu: p.description_ru ?? undefined,
    priceCents: p.price_cents,
    stock: p.stock,
    imageUrl: p.image_url ?? undefined,
    isActive: p.is_active,
  };
}

function AdminProductsPage() {
  const { user } = Route.useRouteContext();
  const { t } = useT();
  const { data: products, isPending, error } = useQuery(allProductsQuery);

  const [editing, setEditing] = useState<Editing | undefined>(undefined);

  const addButton = (
    <Button
      className="rounded-full bg-primary hover:bg-primary/90"
      onClick={() => setEditing(null)}
    >
      <Plus className="mr-1.5 h-4 w-4" /> Add product
    </Button>
  );

  return (
    <DashboardShell user={user} nav={ADMIN_NAV}>
      <PageHeader
        title={t("nav.products")}
        subtitle="Everything on sale in the store. Anything marked Live shows to shoppers; Hidden keeps it off the shelf."
        action={addButton}
      />

      {error && <EmptyState icon={Package} title="Couldn't load products" hint={error.message} />}

      {isPending && !error ? (
        <Skeleton className="h-72 rounded-3xl" />
      ) : !error && (products?.length ?? 0) === 0 ? (
        <EmptyState
          icon={Package}
          title="No products yet"
          hint="Add your first item and it'll appear in the store the moment you mark it Live."
          action={addButton}
        />
      ) : (
        !error && (
          <Card className="overflow-hidden rounded-3xl border-border/60 p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead>Stock</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(products ?? []).map((p) => (
                    <ProductTableRow key={p.id} product={p} onEdit={() => setEditing(p)} />
                  ))}
                </TableBody>
              </Table>
            </div>
          </Card>
        )
      )}

      {editing !== undefined && (
        <ProductEditor product={editing} onClose={() => setEditing(undefined)} />
      )}
    </DashboardShell>
  );
}

function ProductTableRow({ product, onEdit }: { product: ProductRow; onEdit: () => void }) {
  const queryClient = useQueryClient();
  const meta = PRODUCTS[product.category];
  const Icon = meta.icon;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["products"] });

  const toggle = useMutation({
    mutationFn: (isActive: boolean) =>
      updateProduct({ data: { ...toInput(product), isActive, id: product.id } }),
    onSuccess: (r, isActive) => {
      if (!r.ok) return toast.error(r.message);
      invalidate();
      toast.success(isActive ? "Now live in the store" : "Hidden from the store");
    },
  });

  const remove = useMutation({
    mutationFn: () => deleteProduct({ data: { id: product.id } }),
    onSuccess: (r) => {
      if (!r.ok) return toast.error(r.message);
      invalidate();
      toast.success(`${product.name} removed`);
    },
  });

  return (
    <TableRow>
      <TableCell>
        <div className="flex items-center gap-3">
          {product.image_url ? (
            <img
              src={product.image_url}
              alt=""
              className="h-11 w-11 shrink-0 rounded-xl border border-border/60 object-cover"
            />
          ) : (
            <div
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                meta.tile,
              )}
            >
              <Icon className="h-5 w-5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate font-semibold">{product.name}</p>
            <p className="truncate text-sm text-muted-foreground">{meta.label}</p>
          </div>
        </div>
      </TableCell>

      <TableCell className="font-semibold">{formatMoney(product.price_cents)}</TableCell>

      <TableCell>
        {product.stock > 0 ? (
          <span>{product.stock}</span>
        ) : (
          <span className="text-destructive">Out of stock</span>
        )}
      </TableCell>

      <TableCell>
        <div className="flex items-center gap-2">
          <Switch
            checked={product.is_active}
            disabled={toggle.isPending}
            onCheckedChange={(v) => toggle.mutate(v)}
            aria-label={product.is_active ? "Hide from store" : "Make live in store"}
          />
          <Badge
            variant="outline"
            className={cn(
              "rounded-full",
              product.is_active
                ? "border-accent/40 bg-accent/20 text-accent-foreground"
                : "bg-muted text-muted-foreground",
            )}
          >
            {product.is_active ? "Live" : "Hidden"}
          </Badge>
        </div>
      </TableCell>

      <TableCell>
        <div className="flex items-center justify-end gap-1">
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={onEdit}
            aria-label={`Edit ${product.name}`}
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="rounded-full text-muted-foreground hover:text-destructive"
                aria-label={`Delete ${product.name}`}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent className="rounded-3xl">
              <AlertDialogHeader>
                <AlertDialogTitle>Delete {product.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes it from the store for good. To just take it off the shelf, switch it
                  to Hidden instead.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-full">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  onClick={() => remove.mutate()}
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </TableCell>
    </TableRow>
  );
}

function ProductEditor({ product, onClose }: { product: Editing; onClose: () => void }) {
  const queryClient = useQueryClient();
  const isEdit = product !== null;

  const [category, setCategory] = useState<ProductCategory>(product?.category ?? "toy");
  const [name, setName] = useState(product?.name ?? "");
  const [nameKa, setNameKa] = useState(product?.name_ka ?? "");
  const [nameRu, setNameRu] = useState(product?.name_ru ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [descriptionKa, setDescriptionKa] = useState(product?.description_ka ?? "");
  const [descriptionRu, setDescriptionRu] = useState(product?.description_ru ?? "");
  // Price is edited in major units; the server wants integer cents.
  const [price, setPrice] = useState(product ? (product.price_cents / 100).toFixed(2) : "");
  const [stock, setStock] = useState(product ? String(product.stock) : "0");
  const [imageUrl, setImageUrl] = useState(product?.image_url ?? "");
  const [isActive, setIsActive] = useState(product?.is_active ?? true);

  const save = useMutation({
    mutationFn: (payload: ReturnType<typeof toInput>) =>
      isEdit
        ? updateProduct({ data: { ...payload, id: product.id } })
        : createProduct({ data: payload }),
    onSuccess: (r) => {
      if (!r.ok) return toast.error(r.message);
      queryClient.invalidateQueries({ queryKey: ["products"] });
      toast.success(isEdit ? "Product updated" : "Product added");
      onClose();
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) return toast.error("A product needs a name.");

    const priceValue = Number(price);
    if (price.trim() === "" || Number.isNaN(priceValue) || priceValue < 0) {
      return toast.error("Enter a price of 0 or more.");
    }

    const stockValue = Number(stock);
    if (!Number.isInteger(stockValue) || stockValue < 0) {
      return toast.error("Stock must be a whole number of 0 or more.");
    }

    save.mutate({
      category,
      name: name.trim(),
      nameKa: nameKa.trim() || undefined,
      nameRu: nameRu.trim() || undefined,
      description: description.trim() || undefined,
      descriptionKa: descriptionKa.trim() || undefined,
      descriptionRu: descriptionRu.trim() || undefined,
      priceCents: Math.round(priceValue * 100),
      stock: stockValue,
      imageUrl: imageUrl.trim() || undefined,
      isActive,
    });
  };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl">
        <DialogHeader>
          <DialogTitle className="text-2xl">
            {isEdit ? "Edit product" : "Add a product"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4 pt-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="mb-2 block">Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as ProductCategory)}>
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRODUCT_CATEGORY_LIST.map((c) => (
                    <SelectItem key={c} value={c}>
                      {PRODUCTS[c].label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-cream/60 px-4">
              <Label htmlFor="pr-active" className="font-semibold">
                Live
              </Label>
              <Switch
                id="pr-active"
                checked={isActive}
                onCheckedChange={setIsActive}
                aria-label="Live in the store"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="pr-name" className="mb-2 block">
              Name
            </Label>
            <Input
              id="pr-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-11 rounded-xl"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="pr-name-ka" className="mb-2 block">
                Name (Georgian)
              </Label>
              <Input
                id="pr-name-ka"
                value={nameKa}
                onChange={(e) => setNameKa(e.target.value)}
                placeholder="ქართულად"
                className="h-11 rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="pr-name-ru" className="mb-2 block">
                Name (Russian)
              </Label>
              <Input
                id="pr-name-ru"
                value={nameRu}
                onChange={(e) => setNameRu(e.target.value)}
                placeholder="по-русски"
                className="h-11 rounded-xl"
              />
            </div>
          </div>

          <div>
            <Label htmlFor="pr-desc" className="mb-2 block">
              Description
            </Label>
            <Textarea
              id="pr-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is it, and why will pets love it?"
              className="min-h-20 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="pr-desc-ka" className="mb-2 block">
                Description (Georgian)
              </Label>
              <Textarea
                id="pr-desc-ka"
                value={descriptionKa}
                onChange={(e) => setDescriptionKa(e.target.value)}
                className="min-h-20 rounded-xl"
              />
            </div>
            <div>
              <Label htmlFor="pr-desc-ru" className="mb-2 block">
                Description (Russian)
              </Label>
              <Textarea
                id="pr-desc-ru"
                value={descriptionRu}
                onChange={(e) => setDescriptionRu(e.target.value)}
                className="min-h-20 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="pr-price" className="mb-2 block">
                Price ($)
              </Label>
              <Input
                id="pr-price"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="19.99"
                className="h-11 rounded-xl"
                required
              />
            </div>
            <div>
              <Label htmlFor="pr-stock" className="mb-2 block">
                Stock
              </Label>
              <Input
                id="pr-stock"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                placeholder="0"
                className="h-11 rounded-xl"
                required
              />
            </div>
          </div>

          <div>
            <Label htmlFor="pr-image" className="mb-2 block">
              Image URL
            </Label>
            <Input
              id="pr-image"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="https://…"
              className="h-11 rounded-xl"
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" className="rounded-full" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              className="rounded-full bg-primary hover:bg-primary/90"
              disabled={save.isPending}
            >
              {isEdit ? "Save changes" : "Add product"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
