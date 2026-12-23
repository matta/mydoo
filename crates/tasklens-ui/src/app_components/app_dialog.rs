use crate::dioxus_components::dialog::DialogRoot;
use dioxus::prelude::*;

/// A modal dialog that closes on Escape or a click outside it.
///
/// This doesn't use `DialogRoot`'s `on_open_change`, which fires as soon as an
/// outside press starts. Closing then would let the rest of a tap land on
/// whatever is underneath, such as a delete button.
#[component]
pub(crate) fn AppDialog(on_close: EventHandler<()>, children: Element) -> Element {
    rsx! {
        div {
            style: "display: contents",
            onclick: move |_| on_close.call(()),
            onkeydown: move |event| {
                if event.key() == Key::Escape {
                    on_close.call(());
                }
            },
            DialogRoot { open: true, "data-testid": "dialog-backdrop",
                // Holds focus, so that Escape comes here and not to whatever is
                // underneath.
                div {
                    style: "outline: none",
                    tabindex: "-1",
                    onmounted: move |event| async move {
                        let _ = event.set_focus(true).await;
                    },
                    onclick: move |event| event.stop_propagation(),
                    {children}
                }
            }
        }
    }
}
