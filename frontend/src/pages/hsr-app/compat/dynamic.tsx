import { lazy, Suspense, type ComponentType } from "react";

type DynamicOptions = {
    loading?: ComponentType;
    ssr?: boolean;
};

type DynamicResult<Props> = { default: ComponentType<Props> } | ComponentType<Props>;

function isModule<Props>(result: DynamicResult<Props>): result is { default: ComponentType<Props> } {
    return typeof result === "object" && result !== null && "default" in result;
}

export default function dynamic<Props extends object>(
    loader: () => Promise<DynamicResult<Props>>,
    options: DynamicOptions = {},
) {
    const LazyComponent = lazy(async () => {
        const result = await loader();
        return isModule(result) ? result : { default: result };
    });

    function DynamicComponent(props: Props) {
        const Loading = options.loading;
        return (
            <Suspense fallback={Loading ? <Loading /> : null}>
                <LazyComponent {...props} />
            </Suspense>
        );
    }

    return DynamicComponent;
}
