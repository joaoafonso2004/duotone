Pod::Spec.new do |s|
  s.name           = 'DuotoneEscuta'
  s.version        = '1.0.0'
  s.summary        = 'Ouvir uns segundos do microfone'
  s.description    = 'Grava uns segundos do microfone em mono a 16 kHz para reconhecer a musica que toca a volta.'
  s.author         = 'Duotone'
  s.homepage       = 'https://github.com/duotone/duotone'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.{h,m,swift}'
end
