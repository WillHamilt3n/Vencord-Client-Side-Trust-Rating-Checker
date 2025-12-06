import { definePluginSettings } from "@api/Settings";
import { Devs } from "@utils/constants";
import definePlugin, { OptionType } from "@utils/types";
import { UserStore } from "@webpack/common";
import { React } from "@webpack/common";
import { User } from "discord-types/general";
import "./styles.css";

interface TrustRatingData {
    trustLevel: number;
    accountAge: number;
    verified: boolean;
    flags: number;
}

const settings = definePluginSettings({
    showInProfile: {
        type: OptionType.BOOLEAN,
        description: "Show trust rating in user profile",
        default: true,
    },
    showInMessages: {
        type: OptionType.BOOLEAN,
        description: "Show trust rating in message headers",
        default: false,
    },
    trustRatingColor: {
        type: OptionType.STRING,
        description: "Color for trust rating display",
        default: "#5865F2",
    },
});

/**
 * Calculates a trust rating based on Discord user data
 * This uses Discord's internal trust indicators
 */
function calculateTrustRating(user: User): TrustRatingData {
    const accountAge = Date.now() - new Date(user.createdAt).getTime();
    const daysSinceCreation = accountAge / (1000 * 60 * 60 * 24);
    
    // Base trust level calculation
    let trustLevel = 0;
    
    // Account age factor (older accounts = more trust)
    if (daysSinceCreation > 365) trustLevel += 30;
    else if (daysSinceCreation > 180) trustLevel += 20;
    else if (daysSinceCreation > 90) trustLevel += 10;
    else if (daysSinceCreation > 30) trustLevel += 5;
    
    // Verified email/phone (flags)
    const flags = user.flags || 0;
    if (flags & 1) trustLevel += 20; // Discord Employee
    if (flags & 2) trustLevel += 15; // Partnered Server Owner
    if (flags & 4) trustLevel += 10; // HypeSquad Events
    if (flags & 8) trustLevel += 5;  // Bug Hunter Level 1
    if (flags & 64) trustLevel += 10; // House Bravery
    if (flags & 128) trustLevel += 10; // House Brilliance
    if (flags & 256) trustLevel += 10; // House Balance
    if (flags & 512) trustLevel += 5;  // Early Supporter
    if (flags & 16384) trustLevel += 5; // Bug Hunter Level 2
    if (flags & 131072) trustLevel += 10; // Early Verified Bot Developer
    if (flags & 262144) trustLevel += 5; // Discord Certified Moderator
    
    // Premium status (Nitro)
    if (user.premiumType) trustLevel += 5;
    
    // Avatar (users with custom avatars are more likely to be legitimate)
    if (user.avatar && user.avatar !== user.id) trustLevel += 5;
    
    // Username discriminator (new username system vs old)
    if (!user.discriminator || user.discriminator === "0") {
        // New username system - generally newer accounts
        if (daysSinceCreation > 180) trustLevel += 5;
    }
    
    // Cap at 100
    trustLevel = Math.min(100, trustLevel);
    
    return {
        trustLevel,
        accountAge: daysSinceCreation,
        verified: !!(flags & (1 | 2 | 131072 | 262144)),
        flags,
    };
}

/**
 * Gets trust rating color based on level
 */
function getTrustRatingColor(level: number): string {
    if (level >= 70) return "#57F287"; // Green - High trust
    if (level >= 50) return "#FEE75C"; // Yellow - Medium trust
    if (level >= 30) return "#ED4245"; // Red - Low trust
    return "#99AAB5"; // Grey - Very low trust
}

/**
 * Formats trust rating for display
 */
function formatTrustRating(level: number): string {
    return `${level}%`;
}

/**
 * Gets trust rating CSS class based on level
 */
function getTrustRatingClass(level: number): string {
    if (level >= 70) return "trust-rating-high";
    if (level >= 50) return "trust-rating-medium";
    if (level >= 30) return "trust-rating-low";
    return "trust-rating-very-low";
}

/**
 * Trust Rating Component
 */
function TrustRatingDisplay({ userId }: { userId: string }) {
    if (!userId) return null;
    
    const user = UserStore.getUser(userId);
    if (!user || !user.createdAt) return null;

    try {
        const trustData = calculateTrustRating(user);
        const color = getTrustRatingColor(trustData.trustLevel);
        const ratingClass = getTrustRatingClass(trustData.trustLevel);
        const daysOld = Math.floor(trustData.accountAge);

        return (
            <div className="trust-rating-container">
                <span className="trust-rating-label">Trust Rating</span>
                <div className="trust-rating-bar">
                    <div
                        className={`trust-rating-bar-fill ${ratingClass}`}
                        style={{ width: `${trustData.trustLevel}%` }}
                    />
                </div>
                <span
                    className="trust-rating-value"
                    style={{ color }}
                >
                    {formatTrustRating(trustData.trustLevel)}
                </span>
                <div className="trust-rating-tooltip">
                    Account Age: {daysOld} days
                    {trustData.verified && " • Verified"}
                </div>
            </div>
        );
    } catch (error) {
        console.error("[TrustRating] Error calculating trust rating:", error);
        return null;
    }
}

/**
 * Trust Rating Badge Component (for message headers)
 */
function TrustRatingBadge({ userId }: { userId: string }) {
    if (!userId) return null;
    
    const user = UserStore.getUser(userId);
    if (!user || !user.createdAt) return null;

    try {
        const trustData = calculateTrustRating(user);
        const color = getTrustRatingColor(trustData.trustLevel);
        const ratingClass = getTrustRatingClass(trustData.trustLevel);

        return (
            <span
                className="trust-rating-badge"
                style={{ color }}
                title={`Trust Rating: ${formatTrustRating(trustData.trustLevel)}`}
            >
                {formatTrustRating(trustData.trustLevel)}
            </span>
        );
    } catch (error) {
        console.error("[TrustRating] Error calculating trust rating badge:", error);
        return null;
    }
}

export default definePlugin({
    name: "TrustRating",
    description: "Displays a user's trust rating based on account age, verification status, and other Discord trust indicators",
    authors: [Devs.User],
    settings,
    
    patches: [
        // Patch user profile - inject trust rating in the user info section
        {
            find: "UserPopoutUpsellSource.USER_PROFILE",
            replacement: {
                match: /(UserPopoutUpsellSource\.USER_PROFILE[^}]*\})/,
                replace: "$1,$self.renderTrustRating(arguments[0]?.user?.id),",
            },
        },
        // Alternative patch for user profile body - look for user info container
        {
            find: '"userPopout"',
            replacement: {
                match: /(children:\[)([^\]]*userInfoSection[^\]]*)(\])/,
                replace: "$1$2,$self.renderTrustRating(this?.props?.user?.id || this?.user?.id),$3",
            },
        },
        // Patch message header - inject trust rating badge after username
        {
            find: '"message","username"',
            replacement: {
                match: /(className:\w+\.username[^}]*)(\})/,
                replace: "$1,$self.renderTrustRatingBadge(this?.props?.message?.author?.id || this?.message?.author?.id),$2",
            },
        },
        // Alternative message patch - find message header container
        {
            find: '"messageHeader"',
            replacement: {
                match: /(children:\[)([^\]]*username[^\]]*)(\])/,
                replace: "$1$2,$self.renderTrustRatingBadge(this?.props?.message?.author?.id || this?.message?.author?.id),$3",
            },
        },
    ],
    
    renderTrustRating(userId?: string) {
        if (!settings.store.showInProfile || !userId) return null;
        return React.createElement(TrustRatingDisplay, { userId });
    },
    
    renderTrustRatingBadge(userId?: string) {
        if (!settings.store.showInMessages || !userId) return null;
        return React.createElement(TrustRatingBadge, { userId });
    },
    
    start() {
        // Plugin initialization
    },
    
    stop() {
        // Cleanup if needed
    },
});

