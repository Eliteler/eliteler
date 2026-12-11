<?php

/*
 |--------------------------------------------------------------------------
 | GoBiz vCard SaaS
 |--------------------------------------------------------------------------
 | Developed by NativeCode © 2021 - https://nativecode.in
 | All rights reserved
 | Unauthorized distribution is prohibited
 |--------------------------------------------------------------------------
*/


namespace App\Http\Controllers\Admin;

use App\BusinessCard;
use App\User;
use App\Http\Controllers\Controller;
use App\Http\Controllers\User\CardController as UserCardController;
use App\Http\Controllers\User\DuplicateController;
use App\Http\Controllers\User\StoreController as UserStoreController;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

/**
 * Business cards and stores created by customers.
 *
 * business_cards.card_status: activated / inactive / deleted (deleted are hidden)
 * business_cards.status: '1', or '0' when the owner's account is suspended/inactive
 * visitors.card_id holds business_cards.card_id (see App\Services\Analytics\VisitTracker).
 */
class CreatedCardsController extends Controller
{
    private const TABS = ['all', 'active', 'inactive', 'disabled'];

    private const SORTS = ['newest', 'oldest', 'visits', 'title'];

    /** User-panel pages an administrator can open for a card (the owner's own "Actions" menu). */
    private const CARD_PAGES = [
        'vcard' => [
            'edit'         => 'user.edit.card',
            'preview'      => 'user.view.preview',
            'domain'       => 'user.connect.domain',
            'analytics'    => 'user.visitors',
            'newsletters'  => 'user.newsletter',
            'enquiries'    => 'user.enquiries',
            'contacts'     => 'user.contacts',
            'appointments' => 'user.appointments',
            'bookings'     => 'user.all.service.booking',
        ],
        'store' => [
            'edit'        => 'user.edit.store',
            'preview'     => 'user.view.preview',
            'domain'      => 'user.connect.domain',
            'analytics'   => 'user.visitors',
            'newsletters' => 'user.newsletter',
            'categories'  => 'user.edit.categories',
            'products'    => 'user.edit.products',
            'orders'      => 'user.store.orders',
        ],
    ];

    /** Themes without newsletter and service booking sections (same range as the user panel). */
    private const LIMITED_THEMES = [588969111014, 588969111021];

    public function __construct()
    {
        $this->middleware('auth');
    }

    public function createdCards(Request $request)
    {
        return $this->index($request, 'vcard');
    }

    public function createdStores(Request $request)
    {
        return $this->index($request, 'store');
    }

    /**
     * Open a customer's card/store in the user panel editor as administrator.
     * The owner is remembered in the session (see AdminCardContext middleware);
     * the admin stays logged in to their own account.
     */
    public function editCard(Request $request, string $id)
    {
        return $this->openCard($request, $id, 'edit');
    }

    /**
     * Open any of the owner's own pages for a card/store (edit, preview, custom
     * domain, analytics, enquiries, ...) in the user panel as administrator.
     * Same list as the owner's "Actions" menu; see CARD_PAGES.
     */
    public function openCard(Request $request, string $id, string $page = 'edit')
    {
        $card = BusinessCard::where('card_id', $id)->where('card_status', '!=', 'deleted')->first();

        if (! $card) {
            return redirect()->route('admin.created.cards')->with('failed', __('Card not found!'));
        }

        $listRoute = $card->card_type === 'store' ? 'admin.created.stores' : 'admin.created.cards';
        $route     = self::CARD_PAGES[$card->card_type === 'store' ? 'store' : 'vcard'][$page] ?? null;

        if (! $route) {
            return redirect()->route($listRoute)->with('failed', __('This page is not available for this card.'));
        }

        $owner = User::where('user_id', $card->user_id)->first();

        if (! $owner) {
            return redirect()->route($listRoute)->with('failed', __('Unable to find user account!'));
        }

        if ((int) $owner->id !== (int) Auth::id()) {
            // Only the super admin is switched to the owner inside the user panel (AdminCardContext)
            if ((int) $request->user()->role_id !== 1) {
                return redirect()->route($listRoute)->with('failed', __('Only the main administrator can open customer cards.'));
            }

            if ((int) $owner->role_id !== 2 || (int) $owner->status !== 1) {
                return redirect()->route($listRoute)->with('failed', __(':name is not an active account.', ['name' => $owner->name]));
            }

            $request->session()->put('admin_card_context', [
                'owner_id' => $owner->id,
                'card_id'  => $card->card_id,
                'type'     => $card->card_type,
            ]);
        } else {
            $request->session()->forget('admin_card_context');
        }

        return redirect()->route($route, $card->card_id);
    }

    /** Duplicate a card/store inside its owner's account (same as the owner's "Duplicate"). */
    public function duplicateCard(Request $request, string $id)
    {
        return $this->ownerAction($request, $id, 'duplicate');
    }

    /** Enable or disable a card/store (same as the owner's "Enable" / "Disable"). */
    public function toggleStatus(Request $request, string $id)
    {
        return $this->ownerAction($request, $id, 'status');
    }

    /** Delete a card/store (same as the owner's "Delete"). */
    public function deleteCard(Request $request, string $id)
    {
        return $this->ownerAction($request, $id, 'delete');
    }

    /**
     * Run one of the owner's own card actions on their behalf. The user-panel
     * controllers are reused as they are (plan limits, copied content, custom
     * domain check), with the owner as the acting user for this call only.
     */
    private function ownerAction(Request $request, string $id, string $action)
    {
        $card = BusinessCard::where('card_id', $id)->where('card_status', '!=', 'deleted')->first();

        if (! $card) {
            return back()->with('failed', __('Card not found!'));
        }

        $owner = User::where('user_id', $card->user_id)->first();

        if (! $owner) {
            return back()->with('failed', __('Unable to find user account!'));
        }

        $enabling = $action === 'status' && $card->card_status !== 'activated';

        // Duplicating and enabling are counted against the owner's plan
        if ($action === 'duplicate' || $enabling) {
            if ((int) $owner->status !== 1) {
                return back()->with('failed', __(':name is not an active account.', ['name' => $owner->name]));
            }

            if (! json_decode($owner->plan_details ?? '')) {
                return back()->with('failed', __(':name has no active plan. Assign a plan to this customer first.', ['name' => $owner->name]));
            }
        }

        $admin   = Auth::user();
        $isStore = $card->card_type === 'store';

        $request->session()->forget(['success', 'failed']);
        $request->query->set('id', $card->card_id);
        $request->query->set('type', $isStore ? 'store' : 'vcard');

        Auth::guard()->setUser($owner);

        try {
            match ($action) {
                'duplicate' => app(DuplicateController::class)->duplicate($request),
                'status'    => app(UserCardController::class)->cardStatus($request, $card->card_id),
                'delete'    => $isStore
                    ? app(UserStoreController::class)->deleteStore($request)
                    : app(UserCardController::class)->deleteCard($request),
            };
        } catch (\Throwable $e) {
            report($e);
            $request->session()->forget('success');
            $request->session()->flash('failed', __('Something went wrong!'));
        } finally {
            Auth::guard()->setUser($admin);
        }

        // The owner's controller explained why it refused (plan limit, custom domain, ...)
        if ($request->session()->has('failed')) {
            $request->session()->forget('success');

            return back();
        }

        $message = match ($action) {
            'duplicate' => __(':title was duplicated.', ['title' => $card->title]),
            'delete'    => __(':title was deleted.', ['title' => $card->title]),
            default     => $enabling
                ? __(':title is now enabled.', ['title' => $card->title])
                : __(':title is now disabled.', ['title' => $card->title]),
        };

        return back()->with('success', $message);
    }

    /**
     * Start the card/store builder in the user panel on behalf of a customer
     * (?customer=<user_id>) or in the administrator's own account (no customer).
     * Only the super admin can act inside the user panel.
     */
    public function createCard(Request $request)
    {
        $type      = $request->query('type') === 'store' ? 'store' : 'vcard';
        $listRoute = $type === 'store' ? 'admin.created.stores' : 'admin.created.cards';
        $builder   = $type === 'store' ? 'user.create.store' : 'user.choose.card.type';

        if ((int) $request->user()->role_id !== 1) {
            return redirect()->route($listRoute)->with('failed', __('Only the main administrator can create cards for customers.'));
        }

        $customerId = (string) $request->query('customer', '');

        // The administrator's own account
        if ($customerId === '') {
            $request->session()->forget('admin_card_context');

            return redirect()->route($builder);
        }

        $owner = User::where('user_id', $customerId)->where('role_id', 2)->first();

        if (! $owner) {
            return redirect()->route($listRoute)->with('failed', __('Unable to find user account!'));
        }

        if ((int) $owner->status !== 1) {
            return redirect()->route($listRoute)->with('failed', __(':name is not an active account.', ['name' => $owner->name]));
        }

        $plan = json_decode($owner->plan_details ?? '');

        if (! $plan || ! $owner->plan_validity || Carbon::parse($owner->plan_validity)->isPast()) {
            return redirect()->route($listRoute)->with('failed', __(':name has no active plan. Assign a plan to this customer first.', ['name' => $owner->name]));
        }

        $limit = (int) ($type === 'store' ? ($plan->no_of_stores ?? 0) : ($plan->no_of_vcards ?? 0));
        $used  = BusinessCard::where('user_id', $owner->user_id)->where('card_type', $type)->where('card_status', 'activated')->count();

        if ($limit !== 999 && $used >= $limit) {
            return redirect()->route($listRoute)->with('failed', __(':name has reached the limit of their plan (:used of :limit).', ['name' => $owner->name, 'used' => $used, 'limit' => $limit]));
        }

        $request->session()->put('admin_card_context', [
            'owner_id' => $owner->id,
            'card_id'  => null,
            'type'     => $type,
        ]);

        return redirect()->route($builder);
    }

    /** Show or hide a card in the website "Our Work" section. */
    public function toggleShowcase(Request $request, string $id)
    {
        $card = BusinessCard::where('card_id', $id)->where('card_type', 'vcard')->where('card_status', '!=', 'deleted')->first();

        if (! $card) {
            return back()->with('failed', __('Card not found!'));
        }

        $featured = ! (bool) $card->show_in_showcase;
        BusinessCard::where('card_id', $id)->update(['show_in_showcase' => $featured ? 1 : 0]);

        return back()->with('success', $featured
            ? __(':title is now shown in Our Work on the website.', ['title' => $card->title])
            : __(':title was removed from Our Work.', ['title' => $card->title]));
    }

    /** Leave the customer context and return to the admin list. */
    public function leaveContext(Request $request)
    {
        $type = $request->session()->get('admin_card_context.type', 'vcard');
        $request->session()->forget('admin_card_context');

        return redirect()->route($type === 'store' ? 'admin.created.stores' : 'admin.created.cards');
    }

    private function index(Request $request, string $type)
    {
        $filters = [
            'tab'    => in_array($request->query('tab'), self::TABS, true) ? $request->query('tab') : 'all',
            'search' => trim((string) $request->query('search', '')),
            'plan'   => in_array($request->query('plan'), ['active', 'expired'], true) ? $request->query('plan') : 'all',
            'theme'  => (string) $request->query('theme', 'all'),
            'sort'   => in_array($request->query('sort'), self::SORTS, true) ? $request->query('sort') : 'newest',
        ];

        $base = fn () => BusinessCard::query()
            ->join('users', 'users.user_id', '=', 'business_cards.user_id')
            ->whereIn('users.role_id', [1, 2])
            ->where('business_cards.card_type', $type)
            ->where('business_cards.card_status', '!=', 'deleted');

        $query = $this->filter($base(), $filters)
            ->leftJoin('themes', 'themes.theme_id', '=', 'business_cards.theme_id')
            ->select([
                'business_cards.card_id', 'business_cards.title', 'business_cards.card_url', 'business_cards.custom_domain', 'business_cards.show_in_showcase',
                'business_cards.card_status', 'business_cards.status', 'business_cards.created_at', 'business_cards.theme_id',
                'business_cards.profile', 'users.plan_details as owner_plan_details',
                'users.user_id as owner_id', 'users.name as owner_name', 'users.email as owner_email',
                'users.plan_validity as owner_plan_validity', 'themes.theme_name',
            ])
            ->selectSub(
                DB::table('visitors')->selectRaw('COUNT(*)')->whereColumn('visitors.card_id', 'business_cards.card_id')->where('visitors.is_bot', 0),
                'visits'
            );

        match ($filters['sort']) {
            'oldest' => $query->orderBy('business_cards.id'),
            'visits' => $query->orderByDesc('visits'),
            'title'  => $query->orderBy('business_cards.title'),
            default  => $query->orderByDesc('business_cards.id'),
        };

        $cards = $query->paginate(20)->withQueryString()->through(function ($card) use ($type) {
            $expires = $card->owner_plan_validity ? Carbon::parse($card->owner_plan_validity) : null;
            $plan    = json_decode($card->owner_plan_details ?? '', true) ?: [];
            $limited = (int) $card->theme_id >= self::LIMITED_THEMES[0] && (int) $card->theme_id <= self::LIMITED_THEMES[1];

            return [
                'id'           => $card->card_id,
                'type'         => $type,
                'title'        => $card->title,
                'logo'         => $card->profile ? asset($card->profile) : null,
                'enabled'      => $card->card_status === 'activated',
                // Which of the owner's pages exist for this card (plan features and theme)
                'menu'         => [
                    'analytics'    => ! empty($plan['advanced_analytics']),
                    'newsletters'  => $type === 'store' || ! $limited,
                    'appointments' => $type === 'vcard' && ! empty($plan['appointment']),
                    'bookings'     => $type === 'vcard' && ! $limited && ! empty($plan['service_booking']),
                ],
                'url'          => url($card->card_url),
                'customDomain' => $card->custom_domain ?: null,
                'featured'     => (bool) $card->show_in_showcase,
                'theme'        => $card->theme_name,
                'state'        => (string) $card->status !== '1' ? 'disabled' : ($card->card_status === 'activated' ? 'active' : 'inactive'),
                'visits'       => (int) $card->visits,
                'created'      => $card->created_at?->toIso8601String(),
                'owner'        => [
                    'id'          => $card->owner_id,
                    'name'        => $card->owner_name,
                    'email'       => $card->owner_email,
                    'planExpires' => $expires?->toIso8601String(),
                    'planExpired' => $expires ? $expires->isPast() : true,
                ],
            ];
        });

        $counts = $this->filter($base(), [...$filters, 'tab' => 'all'])
            ->selectRaw('COUNT(*) as `all`')
            ->selectRaw("SUM(business_cards.status = '1' AND business_cards.card_status = 'activated') as active")
            ->selectRaw("SUM(business_cards.status = '1' AND business_cards.card_status = 'inactive') as inactive")
            ->selectRaw("SUM(business_cards.status != '1') as disabled")
            ->first();

        $themes = DB::table('themes')
            ->whereIn('theme_id', $base()->select('business_cards.theme_id')->distinct())
            ->orderBy('theme_name')
            ->get(['theme_id', 'theme_name'])
            ->map(fn ($theme) => ['id' => $theme->theme_id, 'name' => $theme->theme_name]);

        return Inertia::render('cards/index', [
            'type'    => $type,
            'canCreate' => (int) $request->user()->role_id === 1,
            'cards'   => $cards,
            'filters' => $filters,
            'counts'  => collect(self::TABS)->mapWithKeys(fn ($tab) => [$tab => (int) $counts->{$tab}]),
            'themes'  => $themes,
        ]);
    }

    private function filter(Builder $query, array $filters): Builder
    {
        $search = $filters['search'];

        return $query
            ->when($filters['tab'] === 'active', fn ($q) => $q->where('business_cards.status', '1')->where('business_cards.card_status', 'activated'))
            ->when($filters['tab'] === 'inactive', fn ($q) => $q->where('business_cards.status', '1')->where('business_cards.card_status', 'inactive'))
            ->when($filters['tab'] === 'disabled', fn ($q) => $q->where('business_cards.status', '!=', '1'))
            ->when($search !== '', fn ($q) => $q->where(function ($q) use ($search) {
                $q->where('business_cards.title', 'like', "%{$search}%")
                    ->orWhere('business_cards.card_url', 'like', "%{$search}%")
                    ->orWhere('business_cards.custom_domain', 'like', "%{$search}%")
                    ->orWhere('users.name', 'like', "%{$search}%")
                    ->orWhere('users.email', 'like', "%{$search}%");
            }))
            ->when($filters['plan'] === 'active', fn ($q) => $q->where('users.plan_validity', '>=', Carbon::now()))
            ->when($filters['plan'] === 'expired', fn ($q) => $q->where(fn ($q) => $q->whereNull('users.plan_validity')->orWhere('users.plan_validity', '<', Carbon::now())))
            ->when($filters['theme'] !== 'all', fn ($q) => $q->where('business_cards.theme_id', $filters['theme']));
    }
}
