// Synthetic test only. Read the marker and four corner pixels, never save frames.
#include <windows.h>
#include <d3d11.h>
#include <windows.graphics.capture.interop.h>
#include <windows.graphics.directx.direct3d11.interop.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Graphics.Capture.h>
#include <winrt/Windows.Graphics.DirectX.Direct3D11.h>
#include <iostream>
#include <chrono>
#include <vector>
#include <algorithm>
using namespace winrt;
using namespace winrt::Windows::Graphics::Capture;
using namespace winrt::Windows::Graphics::DirectX;
using namespace std::chrono;
int main(int argc, char** argv) {
    if (argc != 3) return 1;
    init_apartment();
    auto hwnd = FindWindowW(nullptr,L"MasterRec - TikTok 9x16");
    DWORD pid = 0;
    if (!hwnd || !GetWindowThreadProcessId(hwnd,&pid) || pid != std::stoul(argv[1])) return 2;
    auto factory = get_activation_factory<GraphicsCaptureItem,IGraphicsCaptureItemInterop>();
    GraphicsCaptureItem item{nullptr};
    check_hresult(factory->CreateForWindow(hwnd,guid_of<GraphicsCaptureItem>(),put_abi(item)));
    auto size = item.Size();
    if (size.Width != 1080 || size.Height != 1920) return 3;
    com_ptr<ID3D11Device> gpu;
    com_ptr<ID3D11DeviceContext> ctx;
    check_hresult(D3D11CreateDevice(nullptr,D3D_DRIVER_TYPE_HARDWARE,nullptr,D3D11_CREATE_DEVICE_BGRA_SUPPORT,
        nullptr,0,D3D11_SDK_VERSION,gpu.put(),nullptr,ctx.put()));
    com_ptr<::IInspectable> inspectable;
    check_hresult(CreateDirect3D11DeviceFromDXGIDevice(gpu.as<IDXGIDevice>().get(),inspectable.put()));
    auto pool = Direct3D11CaptureFramePool::CreateFreeThreaded(inspectable.as<Direct3D11::IDirect3DDevice>(),
        DirectXPixelFormat::B8G8R8A8UIntNormalized, 3, size);
    auto session = pool.CreateCaptureSession(item);
    D3D11_TEXTURE2D_DESC desc = {1,1,1,1,DXGI_FORMAT_B8G8R8A8_UNORM,{1,0},D3D11_USAGE_STAGING,0,D3D11_CPU_ACCESS_READ,0};
    com_ptr<ID3D11Texture2D> pixel;
    check_hresult(gpu->CreateTexture2D(&desc,nullptr,pixel.put()));
    session.StartCapture();
    int count=0, prev=-1, received=0, partial=0, seconds=std::stoi(argv[2]);
    auto start = steady_clock::now()+milliseconds(1500);
    double lastCapture=0, firstCapture=0;
    std::vector<std::pair<double,double>> stalls;
    std::vector<double> gaps;
    while (steady_clock::now()<start+std::chrono::seconds(seconds)) {
        auto frame=pool.TryGetNextFrame();
        if (!frame) { Sleep(1); continue; }
        if (steady_clock::now()<start) continue;
        received++;
        com_ptr<ID3D11Texture2D> source;
        check_hresult(frame.Surface().as<::Windows::Graphics::DirectX::Direct3D11::IDirect3DDxgiInterfaceAccess>()
            ->GetInterface(__uuidof(ID3D11Texture2D),source.put_void()));
        auto sample=[&](UINT x,UINT y) {
            D3D11_BOX box={x,y,0,x+1,y+1,1};
            ctx->CopySubresourceRegion(pixel.get(),0,0,0,0,source.get(),0,&box);
            D3D11_MAPPED_SUBRESOURCE data;
            check_hresult(ctx->Map(pixel.get(),0,D3D11_MAP_READ,0,&data));
            auto value=*static_cast<unsigned*>(data.pData);
            ctx->Unmap(pixel.get(),0);
            return value;
        };
        if (received==1) for (auto x:{0,1079}) for (auto y:{0,1919})
            if ((sample(x,y)&0xffffff)!=255) return 4;
        const auto top=sample(120,120)&0xffffff;
        if ((sample(20,20)&0xffffff)!=255 || top!=(sample(920,1760)&0xffffff)) partial++;
        int value=(top>>16)&255;
        if (value!=prev) {
            double captureMs = duration<double,std::milli>(frame.SystemRelativeTime()).count();
            if (!count) firstCapture=captureMs;
            else {
                gaps.push_back(captureMs-lastCapture);
                if (gaps.back()>51) stalls.emplace_back((captureMs-firstCapture)/1000,gaps.back());
            }
            lastCapture=captureMs;
            count++;
            prev=value;
        }
    }
    session.Close();
    pool.Close();
    if (gaps.empty()) return 5;
    std::sort(gaps.begin(),gaps.end());
    for (size_t i=0;i<(std::min)(stalls.size(),size_t(25));i++)
        std::cout<<"t="<<stalls[i].first<<"s gap="<<stalls[i].second<<"ms\n";
    std::cout<<"WGC 1080x1920 frames="<<received<<" unique="<<count<<" fps="<<double(count)/seconds
        <<" partial="<<partial<<" p95_ms="<<gaps[gaps.size()*95/100]<<" max_ms="<<gaps.back()
        <<" gaps_over_51ms="<<(gaps.end()-std::upper_bound(gaps.begin(),gaps.end(),51.0))<<std::endl;
    return partial ? 6 : count>=29*seconds ? 0 : 5;
}
