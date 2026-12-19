import { Fragment, useMemo, type ReactNode } from "react";
import de from "../messages/de.json";
import en from "../messages/en.json";
import es from "../messages/es.json";
import fr from "../messages/fr.json";
import id from "../messages/id.json";
import ja from "../messages/ja.json";
import ko from "../messages/ko.json";
import pt from "../messages/pt.json";
import ru from "../messages/ru.json";
import th from "../messages/th.json";
import vi from "../messages/vi.json";
import zh from "../messages/zh.json";
import useLocaleStore from "@hsr/stores/localeStore";

type MessageTree = Record<string, unknown>;
type TranslationValues = Record<string, string | number | Date>;
type RichTranslationValues = Record<string, () => ReactNode>;
type HsrTranslation = {
    (key: string, values?: TranslationValues): string;
    has: (key: string) => boolean;
    rich: (key: string, values?: RichTranslationValues) => ReactNode;
};

const messages: Record<string, MessageTree> = { de, en, es, fr, id, ja, ko, pt, ru, th, vi, zh };

function findMessage(tree: MessageTree, key: string): unknown {
    return key.split(".").reduce<unknown>((current, part) => (
        current && typeof current === "object" ? (current as MessageTree)[part] : undefined
    ), tree);
}

export function useTranslations(namespace?: string) {
    const locale = useLocaleStore((state) => state.locale);

    return useMemo(() => {
        const localeMessages = messages[locale] ?? messages.en;
        const scopedMessages = namespace
            ? findMessage(localeMessages, namespace)
            : localeMessages;
        const scope = scopedMessages && typeof scopedMessages === "object"
            ? scopedMessages as MessageTree
            : localeMessages;

        const translate = ((key: string, values?: TranslationValues): string => {
            const message = findMessage(scope, key);
            if (typeof message !== "string") return key;
            if (!values) return message;
            return message.replace(/\{([^{}]+)\}/g, (match, name: string) => {
                const value = values[name];
                return value === undefined ? match : String(value);
            });
        }) as HsrTranslation;
        translate.has = (key) => typeof findMessage(scope, key) === "string";
        translate.rich = (key, values) => {
            const message = findMessage(scope, key);
            if (typeof message !== "string") return key;
            const parts = message.split(/(\{[^{}]+\})/g);
            return parts.map((part, index) => {
                const match = /^\{([^{}]+)\}$/.exec(part);
                const value = match ? values?.[match[1]] : undefined;
                const content = value ? value() : part;
                return <Fragment key={index}>{content}</Fragment>;
            });
        };
        return translate;
    }, [locale, namespace]);
}
