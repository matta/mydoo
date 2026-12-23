use crate::dioxus_components::select::Select;
use dioxus::prelude::*;

/// A single-choice select whose value is always owned by the caller.
///
/// The vendored `Select` takes its value as an optional signal, which callers
/// can't write inline. This accepts a plain value and passes on the signal that
/// Dioxus makes for it.
#[component]
pub(crate) fn AppSelect(
    value: ReadSignal<Option<String>>,
    on_value_change: Callback<Option<String>>,
    children: Element,
) -> Element {
    rsx! {
        Select { value: Some(value), on_value_change, {children} }
    }
}
