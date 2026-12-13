//! O desfoque do que está atrás da janela, feito pela app (13/12, pedido do João: "faz com
//! que a app ignore as definições do Windows").
//!
//! - **Porquê**: com os "Efeitos de transparência" do Windows desligados (ou a poupança de
//!   energia), o Windows pinta de cor lisa todos os materiais dele: o Mica, o Acrylic e os
//!   antigos. Medido a 13/12 com eles desligados: o `DWMWA_SYSTEMBACKDROP_TYPE`, o
//!   `SetWindowCompositionAttribute` e o `HostBackdropBrush` saem lisos; um
//!   `CompositionBackdropBrush` numa janela transparente vê o ambiente de trabalho.
//! - **O que é**: uma camada do `Windows.UI.Composition` por baixo do WebView2, com esse
//!   pincel, um desfoque gaussiano e um véu escuro para o texto se ler. O resto da janela é
//!   o de sempre: transparente, e a página sem fundo.
//! - Só corre quando o Windows não pinta o dele (`vidro.rs`). Tudo na thread da janela.

use std::cell::RefCell;

use windows::core::{h, implement, Interface, Result, GUID, HSTRING, PCWSTR};
use windows::Foundation::{IPropertyValue, PropertyValue};
use windows::Graphics::Effects::{IGraphicsEffect, IGraphicsEffectSource, IGraphicsEffectSource_Impl, IGraphicsEffect_Impl};
use windows::System::{DispatcherQueue, DispatcherQueueController};
use windows::Win32::Foundation::{E_INVALIDARG, HWND};
use windows::Win32::Graphics::Direct2D::CLSID_D2D1GaussianBlur;
use windows::Win32::System::WinRT::Composition::ICompositorDesktopInterop;
use windows::Win32::System::WinRT::Graphics::Direct2D::{
    IGraphicsEffectD2D1Interop, IGraphicsEffectD2D1Interop_Impl, GRAPHICS_EFFECT_PROPERTY_MAPPING,
};
use windows::Win32::System::WinRT::{CreateDispatcherQueueController, DispatcherQueueOptions, DQTAT_COM_NONE, DQTYPE_THREAD_CURRENT};
use windows::UI::Color;
use windows::UI::Composition::Desktop::DesktopWindowTarget;
use windows::UI::Composition::{CompositionEffectSourceParameter, Compositor};
use windows_numerics::Vector2;

/// O desfoque (o desvio do gaussiano, em píxeis): o do Acrylic do Windows é 30.
const RAIO: f32 = 30.0;
/// O véu escuro por cima do desfoque: sem ele, uma janela branca atrás apagava o texto.
const VEU: Color = Color { A: 110, R: 18, G: 18, B: 22 };

#[implement(IGraphicsEffect, IGraphicsEffectSource, IGraphicsEffectD2D1Interop)]
struct Gaussiano {
    nome: RefCell<HSTRING>,
    fonte: IGraphicsEffectSource,
}

impl IGraphicsEffectSource_Impl for Gaussiano_Impl {}

impl IGraphicsEffect_Impl for Gaussiano_Impl {
    fn Name(&self) -> Result<HSTRING> {
        Ok(self.nome.borrow().clone())
    }
    fn SetName(&self, nome: &HSTRING) -> Result<()> {
        *self.nome.borrow_mut() = nome.clone();
        Ok(())
    }
}

impl IGraphicsEffectD2D1Interop_Impl for Gaussiano_Impl {
    fn GetEffectId(&self) -> Result<GUID> {
        Ok(CLSID_D2D1GaussianBlur)
    }
    fn GetNamedPropertyMapping(&self, _: &PCWSTR, _: *mut u32, _: *mut GRAPHICS_EFFECT_PROPERTY_MAPPING) -> Result<()> {
        Err(E_INVALIDARG.into())
    }
    fn GetPropertyCount(&self) -> Result<u32> {
        Ok(3)
    }
    /// Pela ordem do Direct2D: o desvio, a otimização (1, equilibrada) e as bordas (1, duras).
    fn GetProperty(&self, i: u32) -> Result<IPropertyValue> {
        match i {
            0 => PropertyValue::CreateSingle(RAIO)?.cast(),
            1 | 2 => PropertyValue::CreateUInt32(1)?.cast(),
            _ => Err(E_INVALIDARG.into()),
        }
    }
    fn GetSource(&self, _: u32) -> Result<IGraphicsEffectSource> {
        Ok(self.fonte.clone())
    }
    fn GetSourceCount(&self) -> Result<u32> {
        Ok(1)
    }
}

struct Ligado {
    alvo: DesktopWindowTarget,
    // Vive enquanto a camada viver: sem ele, o Windows desfaz a árvore.
    _compositor: Compositor,
}

thread_local! {
    static LIGADO: RefCell<Option<Ligado>> = const { RefCell::new(None) };
    static FILA: RefCell<Option<DispatcherQueueController>> = const { RefCell::new(None) };
}

/// O `Compositor` precisa de uma fila nesta thread; se o WebView2 já fez uma, serve essa.
fn garantir_fila() -> Result<()> {
    if DispatcherQueue::GetForCurrentThread().is_ok() {
        return Ok(());
    }
    let opcoes = DispatcherQueueOptions {
        dwSize: std::mem::size_of::<DispatcherQueueOptions>() as u32,
        threadType: DQTYPE_THREAD_CURRENT,
        apartmentType: DQTAT_COM_NONE,
    };
    let fila = unsafe { CreateDispatcherQueueController(opcoes)? };
    FILA.with(|f| *f.borrow_mut() = Some(fila));
    Ok(())
}

fn montar(janela: HWND) -> Result<Ligado> {
    garantir_fila()?;
    let compositor = Compositor::new()?;
    let interop: ICompositorDesktopInterop = compositor.cast()?;
    // `false`: por baixo das janelas filhas, que é onde o WebView2 desenha a página.
    let alvo = unsafe { interop.CreateDesktopWindowTarget(janela, false)? };
    let tudo = Vector2 { X: 1.0, Y: 1.0 };

    let entrada = CompositionEffectSourceParameter::Create(h!("atras"))?;
    let efeito: IGraphicsEffect = Gaussiano { nome: RefCell::new(HSTRING::from("desfoque")), fonte: entrada.cast()? }.into();
    let pincel = compositor.CreateEffectFactory(&efeito)?.CreateBrush()?;
    pincel.SetSourceParameter(h!("atras"), &compositor.CreateBackdropBrush()?)?;
    let desfoque = compositor.CreateSpriteVisual()?;
    desfoque.SetRelativeSizeAdjustment(tudo)?;
    desfoque.SetBrush(&pincel)?;

    let veu = compositor.CreateSpriteVisual()?;
    veu.SetRelativeSizeAdjustment(tudo)?;
    veu.SetBrush(&compositor.CreateColorBrushWithColor(VEU)?)?;

    let raiz = compositor.CreateContainerVisual()?;
    raiz.SetRelativeSizeAdjustment(tudo)?;
    raiz.Children()?.InsertAtBottom(&desfoque)?;
    raiz.Children()?.InsertAtTop(&veu)?;
    alvo.SetRoot(&raiz)?;
    Ok(Ligado { alvo, _compositor: compositor })
}

/// Põe o desfoque por baixo da página. Já ligado, não faz nada.
pub fn ligar(janela: HWND) -> Result<()> {
    if LIGADO.with(|l| l.borrow().is_some()) {
        return Ok(());
    }
    let novo = montar(janela)?;
    LIGADO.with(|l| *l.borrow_mut() = Some(novo));
    Ok(())
}

pub fn desligar() {
    if let Some(l) = LIGADO.with(|l| l.borrow_mut().take()) {
        let _ = l.alvo.SetRoot(None);
        let _ = l.alvo.Close();
    }
}
