import { Head, Link, router } from "@inertiajs/react";
import {
    BarChart3,
    CalendarClock,
    Check,
    ClipboardList,
    Contact,
    Copy,
    CopyPlus,
    Download,
    ExternalLink,
    Eye,
    FolderTree,
    Globe,
    Link2,
    Mail,
    MessageSquare,
    MoreHorizontal,
    Package,
    Pencil,
    Plus,
    Power,
    PowerOff,
    QrCode,
    Search,
    ShoppingBag,
    Star,
    Store,
    Trash2,
    UserRound,
    Users,
    X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import QRCode from "react-qr-code";

import { ConfirmDialog } from "@admin/components/confirm-dialog";
import { EmptyState } from "@admin/components/empty-state";
import { PageHeader } from "@admin/components/page-header";
import { Pagination } from "@admin/components/pagination";
import { Badge } from "@admin/components/ui/badge";
import { Button } from "@admin/components/ui/button";
import { Card } from "@admin/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@admin/components/ui/dialog";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@admin/components/ui/dropdown-menu";
import { Input } from "@admin/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@admin/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@admin/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@admin/components/ui/tabs";
import { formatDate, fromNow } from "@admin/lib/date";
import { formatNumber } from "@admin/lib/format";
import { toast } from "@admin/lib/toast";
import { cn } from "@admin/lib/utils";
import type { Paginated } from "@admin/types";

import { CopyCardDialog } from "../customers/components/copy-card-dialog";
import { CreateCardDialog } from "./create-card-dialog";

type CardState = "active" | "inactive" | "disabled";
type Tab = "all" | CardState;
type CardAction = "duplicate" | "status" | "delete";

type CardRow = {
    id: string;
    type: "vcard" | "store";
    title: string;
    logo?: string | null;
    enabled?: boolean;
    menu?: { analytics: boolean; newsletters: boolean; appointments: boolean; bookings: boolean };
    url: string;
    customDomain: string | null;
    featured?: boolean;
    theme: string | null;
    state: CardState;
    visits: number;
    created: string | null;
    owner: { id: string; name: string; email: string; planExpires: string | null; planExpired: boolean };
};

type Filters = { tab: Tab; search: string; plan: string; theme: string; sort: string };

type Props = {
    type: "vcard" | "store";
    canCreate?: boolean;
    cards: Paginated<CardRow>;
    filters: Filters;
    counts: Record<Tab, number>;
    themes: { id: string; name: string }[];
};

const DEFAULTS: Filters = { tab: "all", search: "", plan: "all", theme: "all", sort: "newest" };

const STATE_STYLES: Record<CardState, string> = {
    active: "border-success/30 text-success",
    inactive: "text-muted-foreground",
    disabled: "border-destructive/30 text-destructive",
};

/** The public link of a card: custom domain when connected, otherwise the site link. */
const publicUrl = (card: CardRow) => (card.customDomain ? `https://${card.customDomain}` : card.url);

/** Small copy icon shown next to the card link in the list. */
function CopyLink({ value }: { value: string }) {
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            toast.success(t("Copied to clipboard"));
            window.setTimeout(() => setCopied(false), 1500);
        } catch {
            toast.error(t("Could not copy. Select the text and copy it manually."));
        }
    };

    return (
        <button
            type="button"
            onClick={copy}
            title={t("Copy link")}
            aria-label={t("Copy link")}
            className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
            {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
        </button>
    );
}

/** QR code of a card link, with the card title, downloadable as PNG. */
function QrDialog({ card, onClose }: { card: CardRow | null; onClose: () => void }) {
    const { t } = useTranslation();
    const holder = useRef<HTMLDivElement>(null);
    const link = card ? publicUrl(card) : "";
    // Scans of this code are counted as "QR" in visitor analytics (same as the user panel)
    const value = link ? `${link}${link.includes("?") ? "&" : "?"}src=qr` : "";

    const download = () => {
        const svg = holder.current?.querySelector("svg");
        if (!svg || !card) return;

        const size = 600;
        const padding = 40;
        const titleHeight = 70;
        const image = new Image();
        const source = new XMLSerializer().serializeToString(svg);

        image.onload = () => {
            const canvas = document.createElement("canvas");
            canvas.width = size + padding * 2;
            canvas.height = size + padding * 2 + titleHeight;
            const context = canvas.getContext("2d");
            if (!context) return;

            context.fillStyle = "#ffffff";
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, padding, padding, size, size);
            context.fillStyle = "#111827";
            context.font = "600 30px system-ui, 'Segoe UI', Tahoma, Arial, sans-serif";
            context.textAlign = "center";
            context.textBaseline = "middle";
            context.fillText(card.title, canvas.width / 2, size + padding + titleHeight / 2 + 12, size);

            const anchor = document.createElement("a");
            anchor.href = canvas.toDataURL("image/png");
            anchor.download = `${card.title || "qr-code"}.png`;
            anchor.click();
        };
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
    };

    return (
        <Dialog open={card !== null} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>{t("QR Code")}</DialogTitle>
                    <DialogDescription>{t("Scan the code to open the link.")}</DialogDescription>
                </DialogHeader>
                <div className="flex flex-col items-center gap-3">
                    <div ref={holder} className="rounded-md border bg-white p-3">
                        {value && <QRCode value={value} size={200} level="M" />}
                    </div>
                    <span className="max-w-full truncate text-sm font-medium">{card?.title}</span>
                    <div className="flex max-w-full items-center gap-1">
                        <a
                            href={link}
                            target="_blank"
                            rel="noreferrer"
                            dir="ltr"
                            className="truncate text-xs text-primary hover:underline"
                        >
                            {link.replace(/^https?:\/\//, "")}
                        </a>
                        <CopyLink value={link} />
                    </div>
                    <Button onClick={download} className="w-full">
                        <Download />
                        {t("Download PNG")}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}

export default function CardsIndex({ type, canCreate = false, cards, filters, counts, themes }: Props) {
    const { t } = useTranslation();
    const [search, setSearch] = useState(filters.search);
    const [copying, setCopying] = useState<CardRow | null>(null);
    const [creating, setCreating] = useState(false);
    const [showingQr, setShowingQr] = useState<CardRow | null>(null);
    const [confirming, setConfirming] = useState<{ card: CardRow; action: CardAction } | null>(null);
    const [processing, setProcessing] = useState(false);
    const firstRender = useRef(true);
    const isStore = type === "store";
    const routeName = isStore ? "admin.created.stores" : "admin.created.cards";

    const visit = (next: Partial<Filters>) => {
        const merged = { ...filters, search, ...next };
        const query = Object.fromEntries(
            Object.entries(merged).filter(([key, value]) => value !== DEFAULTS[key as keyof Filters]),
        );
        router.get(route(routeName), query, { preserveState: true, preserveScroll: true, replace: true });
    };

    useEffect(() => {
        if (firstRender.current) {
            firstRender.current = false;
            return;
        }
        const timer = window.setTimeout(() => visit({ search }), 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const title = isStore ? t("Stores") : t("Business cards");
    const filtered = (Object.keys(DEFAULTS) as (keyof Filters)[]).some((key) => filters[key] !== DEFAULTS[key]);
    const stateLabel: Record<CardState, string> = {
        active: t("Active"),
        inactive: t("Inactive"),
        disabled: t("Archived"),
    };

    // An owner page (edit, enquiries, analytics, ...) opened in the user panel as administrator
    const ownerPage = (card: CardRow, page: string) => route("admin.cards.open", { id: card.id, page });

    const runAction = () => {
        if (!confirming) return;
        router.post(
            route(`admin.cards.${confirming.action}`, confirming.card.id),
            {},
            {
                preserveScroll: true,
                onStart: () => setProcessing(true),
                onFinish: () => {
                    setProcessing(false);
                    setConfirming(null);
                },
            },
        );
    };

    const confirmText = (() => {
        if (!confirming) return { title: "", description: "", label: "" };
        const { card, action } = confirming;
        const fill = (text: string) => text.replace(":title", card.title).replace(":owner", card.owner.name);

        if (action === "duplicate") {
            return {
                title: isStore ? t("Duplicate store") : t("Duplicate card"),
                description: fill(t("A copy of “:title” will be created in the same account (:owner).")),
                label: t("Duplicate"),
            };
        }
        if (action === "delete") {
            return {
                title: isStore ? t("Delete store") : t("Delete card"),
                description: fill(t("“:title” will be deleted and its link will stop working.")),
                label: t("Delete"),
            };
        }
        return card.enabled
            ? {
                  title: isStore ? t("Disable store") : t("Disable card"),
                  description: fill(t("“:title” will be hidden from visitors until you enable it again.")),
                  label: t("Disable"),
              }
            : {
                  title: isStore ? t("Enable store") : t("Enable card"),
                  description: fill(t("“:title” will be visible to visitors again.")),
                  label: t("Enable"),
              };
    })();

    return (
        <>
            <Head title={title} />
            <div className="flex flex-1 flex-col gap-6 p-4 lg:p-6">
                <PageHeader
                    title={title}
                    description={
                        isStore
                            ? t("WhatsApp stores created by your customers.")
                            : t("Digital business cards created by your customers.")
                    }
                    breadcrumbs={[
                        { label: t("Dashboard"), href: route("admin.dashboard") },
                        { label: t("Customers"), href: route("admin.customers", { status: "all" }) },
                        { label: title },
                    ]}
                    actions={
                        canCreate ? (
                            <Button onClick={() => setCreating(true)}>
                                <Plus />
                                {isStore ? t("Create store") : t("Create business card")}
                            </Button>
                        ) : undefined
                    }
                />

                <Tabs value={filters.tab} onValueChange={(tab) => visit({ tab: tab as Tab })}>
                    <TabsList>
                        {(["all", "active", "inactive", "disabled"] as Tab[]).map((tab) => (
                            <TabsTrigger key={tab} value={tab}>
                                {tab === "all" ? t("All") : stateLabel[tab]}
                                <span className="text-muted-foreground tabular-nums">{counts[tab]}</span>
                            </TabsTrigger>
                        ))}
                    </TabsList>
                </Tabs>

                <Card className="gap-0 py-0">
                    <div className="flex flex-col gap-2 border-b p-3 lg:flex-row lg:items-center">
                        <div className="relative flex-1">
                            <Search className="pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder={t("Search by title, link, domain or customer...")}
                                className="ps-8"
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-2 sm:flex">
                            <Select value={filters.theme} onValueChange={(theme) => visit({ theme })}>
                                <SelectTrigger className="w-full sm:w-40">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent align="end">
                                    <SelectItem value="all">{t("All themes")}</SelectItem>
                                    {themes.map((theme) => (
                                        <SelectItem key={theme.id} value={theme.id}>
                                            {theme.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <Select value={filters.plan} onValueChange={(plan) => visit({ plan })}>
                                <SelectTrigger className="w-full sm:w-40">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent align="end">
                                    <SelectItem value="all">{t("Any owner plan")}</SelectItem>
                                    <SelectItem value="active">{t("Owner plan active")}</SelectItem>
                                    <SelectItem value="expired">{t("Owner plan expired")}</SelectItem>
                                </SelectContent>
                            </Select>
                            <Select value={filters.sort} onValueChange={(sort) => visit({ sort })}>
                                <SelectTrigger className="col-span-2 w-full sm:w-36">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent align="end">
                                    <SelectItem value="newest">{t("Newest first")}</SelectItem>
                                    <SelectItem value="oldest">{t("Oldest first")}</SelectItem>
                                    <SelectItem value="visits">{t("Most visited")}</SelectItem>
                                    <SelectItem value="title">{t("Title A–Z")}</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {cards.data.length === 0 ? (
                        <EmptyState
                            icon={isStore ? Store : Contact}
                            title={isStore ? t("No stores found") : t("No business cards found")}
                            description={filtered ? t("Try a different search or filter.") : undefined}
                            className="m-4 border-0"
                            action={
                                filtered ? (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            setSearch("");
                                            visit({ ...DEFAULTS });
                                        }}
                                    >
                                        <X />
                                        {t("Clear filters")}
                                    </Button>
                                ) : undefined
                            }
                        />
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow className="hover:bg-transparent">
                                    <TableHead className="ps-4">{isStore ? t("Store") : t("Card")}</TableHead>
                                    <TableHead className="hidden md:table-cell">{t("Owner")}</TableHead>
                                    <TableHead className="hidden xl:table-cell">{t("Theme")}</TableHead>
                                    <TableHead className="hidden sm:table-cell">{t("Status")}</TableHead>
                                    <TableHead className="hidden text-end lg:table-cell">{t("Visits")}</TableHead>
                                    <TableHead className="hidden xl:table-cell">{t("Created")}</TableHead>
                                    <TableHead className="w-12 pe-4" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {cards.data.map((card) => (
                                    <TableRow key={card.id}>
                                        <TableCell className="max-w-[340px] ps-4">
                                            <div className="flex items-center gap-3">
                                                {card.logo ? (
                                                    <img
                                                        src={card.logo}
                                                        alt=""
                                                        loading="lazy"
                                                        className="size-11 shrink-0 rounded-md border bg-white object-cover"
                                                    />
                                                ) : (
                                                    <span className="flex size-11 shrink-0 items-center justify-center rounded-md border bg-muted text-muted-foreground">
                                                        {isStore ? <Store className="size-5" /> : <Contact className="size-5" />}
                                                    </span>
                                                )}
                                                <div className="flex min-w-0 flex-col">
                                                    <a
                                                        href={publicUrl(card)}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        className="truncate font-medium hover:underline"
                                                    >
                                                        {card.title}
                                                    </a>
                                                    {card.featured && (
                                                        <span className="flex items-center gap-1 text-xs font-medium text-amber-600">
                                                            <Star className="size-3 fill-current" />
                                                            {t("Our Work")}
                                                        </span>
                                                    )}
                                                    <span className="flex min-w-0 items-center gap-1">
                                                        <a
                                                            href={card.url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            dir="ltr"
                                                            className="truncate text-xs text-primary hover:underline"
                                                        >
                                                            {card.url.replace(/^https?:\/\//, "")}
                                                        </a>
                                                        <CopyLink value={card.url} />
                                                    </span>
                                                    {card.customDomain && (
                                                        <a
                                                            href={`https://${card.customDomain}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            dir="ltr"
                                                            className="flex items-center gap-1 truncate text-xs text-primary hover:underline"
                                                        >
                                                            <Globe className="size-3" />
                                                            {card.customDomain}
                                                        </a>
                                                    )}
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="hidden max-w-[240px] md:table-cell">
                                            <div className="flex flex-col">
                                                <Link
                                                    href={route("admin.view.customer", card.owner.id)}
                                                    className="truncate text-sm hover:underline"
                                                >
                                                    {card.owner.name}
                                                </Link>
                                                <span
                                                    className={cn(
                                                        "truncate text-xs",
                                                        card.owner.planExpired ? "text-destructive" : "text-muted-foreground",
                                                    )}
                                                >
                                                    {card.owner.planExpired
                                                        ? t("Plan expired")
                                                        : `${t("Plan until")} ${formatDate(card.owner.planExpires)}`}
                                                </span>
                                            </div>
                                        </TableCell>
                                        <TableCell className="hidden text-muted-foreground xl:table-cell">{card.theme ?? "—"}</TableCell>
                                        <TableCell className="hidden sm:table-cell">
                                            <Badge variant="outline" className={STATE_STYLES[card.state]}>
                                                {stateLabel[card.state]}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="hidden text-end tabular-nums lg:table-cell">
                                            {formatNumber(card.visits)}
                                        </TableCell>
                                        <TableCell className="hidden xl:table-cell">
                                            <span className="text-sm" title={formatDate(card.created)}>
                                                {fromNow(card.created)}
                                            </span>
                                        </TableCell>
                                        <TableCell className="pe-4 text-end">
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon-sm" aria-label={t("Actions")}>
                                                        <MoreHorizontal />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end" className="max-h-[70vh] overflow-y-auto">
                                                    <DropdownMenuItem asChild>
                                                        <a href={ownerPage(card, "edit")}>
                                                            <Pencil />
                                                            {isStore ? t("Edit store") : t("Edit card")}
                                                        </a>
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem asChild>
                                                        <a href={ownerPage(card, "preview")} target="_blank" rel="noreferrer">
                                                            <Eye />
                                                            {t("Preview")}
                                                        </a>
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem asChild>
                                                        <a href={publicUrl(card)} target="_blank" rel="noreferrer">
                                                            <ExternalLink />
                                                            {isStore ? t("Open store") : t("Open card")}
                                                        </a>
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => setShowingQr(card)}>
                                                        <QrCode />
                                                        {t("QR Code")}
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem asChild>
                                                        <a href={ownerPage(card, "domain")}>
                                                            <Link2 />
                                                            {t("Custom Domain")}
                                                        </a>
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                    {card.menu?.analytics && (
                                                        <DropdownMenuItem asChild>
                                                            <a href={ownerPage(card, "analytics")}>
                                                                <BarChart3 />
                                                                {t("Analytics")}
                                                            </a>
                                                        </DropdownMenuItem>
                                                    )}
                                                    {isStore ? (
                                                        <>
                                                            <DropdownMenuItem asChild>
                                                                <a href={ownerPage(card, "categories")}>
                                                                    <FolderTree />
                                                                    {t("Categories")}
                                                                </a>
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem asChild>
                                                                <a href={ownerPage(card, "products")}>
                                                                    <Package />
                                                                    {t("Products")}
                                                                </a>
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem asChild>
                                                                <a href={ownerPage(card, "orders")}>
                                                                    <ShoppingBag />
                                                                    {t("Manage Orders")}
                                                                </a>
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem asChild>
                                                                <a href={ownerPage(card, "newsletters")}>
                                                                    <Mail />
                                                                    {t("Subscribers")}
                                                                </a>
                                                            </DropdownMenuItem>
                                                        </>
                                                    ) : (
                                                        <>
                                                            {card.menu?.newsletters && (
                                                                <DropdownMenuItem asChild>
                                                                    <a href={ownerPage(card, "newsletters")}>
                                                                        <Mail />
                                                                        {t("Newsletters")}
                                                                    </a>
                                                                </DropdownMenuItem>
                                                            )}
                                                            <DropdownMenuItem asChild>
                                                                <a href={ownerPage(card, "enquiries")}>
                                                                    <MessageSquare />
                                                                    {t("Enquiries")}
                                                                </a>
                                                            </DropdownMenuItem>
                                                            <DropdownMenuItem asChild>
                                                                <a href={ownerPage(card, "contacts")}>
                                                                    <Users />
                                                                    {t("Contacts")}
                                                                </a>
                                                            </DropdownMenuItem>
                                                            {card.menu?.appointments && (
                                                                <DropdownMenuItem asChild>
                                                                    <a href={ownerPage(card, "appointments")}>
                                                                        <CalendarClock />
                                                                        {t("Appointments")}
                                                                    </a>
                                                                </DropdownMenuItem>
                                                            )}
                                                            {card.menu?.bookings && (
                                                                <DropdownMenuItem asChild>
                                                                    <a href={ownerPage(card, "bookings")}>
                                                                        <ClipboardList />
                                                                        {t("Service Bookings")}
                                                                    </a>
                                                                </DropdownMenuItem>
                                                            )}
                                                        </>
                                                    )}
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem asChild>
                                                        <Link href={route("admin.view.customer", card.owner.id)}>
                                                            <UserRound />
                                                            {t("View owner")}
                                                        </Link>
                                                    </DropdownMenuItem>
                                                    {!isStore && (
                                                        <DropdownMenuItem
                                                            onSelect={() =>
                                                                router.post(route("admin.cards.showcase", card.id), {}, { preserveScroll: true })
                                                            }
                                                        >
                                                            <Star />
                                                            {card.featured ? t("Remove from Our Work") : t("Show in Our Work")}
                                                        </DropdownMenuItem>
                                                    )}
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem onSelect={() => setConfirming({ card, action: "duplicate" })}>
                                                        <CopyPlus />
                                                        {t("Duplicate")}
                                                    </DropdownMenuItem>
                                                    <DropdownMenuItem onSelect={() => setCopying(card)}>
                                                        <Copy />
                                                        {t("Copy to another customer")}
                                                    </DropdownMenuItem>
                                                    {card.state !== "disabled" && (
                                                        <DropdownMenuItem onSelect={() => setConfirming({ card, action: "status" })}>
                                                            {card.enabled ? <PowerOff /> : <Power />}
                                                            {card.enabled ? t("Disable") : t("Enable")}
                                                        </DropdownMenuItem>
                                                    )}
                                                    <DropdownMenuSeparator />
                                                    <DropdownMenuItem
                                                        variant="destructive"
                                                        onSelect={() => setConfirming({ card, action: "delete" })}
                                                    >
                                                        <Trash2 />
                                                        {t("Delete")}
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </Card>

                <Pagination data={cards} />
            </div>

            <CopyCardDialog card={copying} ownerId={copying?.owner.id ?? ""} onClose={() => setCopying(null)} />
            <CreateCardDialog open={creating} type={type} onClose={() => setCreating(false)} />
            <QrDialog card={showingQr} onClose={() => setShowingQr(null)} />
            <ConfirmDialog
                open={confirming !== null}
                onOpenChange={(open) => !open && !processing && setConfirming(null)}
                title={confirmText.title}
                description={confirmText.description}
                confirmLabel={confirmText.label}
                destructive={confirming?.action === "delete"}
                processing={processing}
                onConfirm={runAction}
            />
        </>
    );
}
