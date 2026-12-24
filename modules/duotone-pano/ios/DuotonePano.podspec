Pod::Spec.new do |s|
  s.name           = 'DuotonePano'
  s.version        = '1.0.0'
  s.summary        = 'A fotografia do perfil em tecido, em Metal'
  s.description    = 'O pano do perfil: a fotografia de fundo é um tecido que se enrola com o scroll, e o avesso é a seda. Desenhado em Metal, no fotograma do scroll, sem passar pelo JavaScript.'
  s.author         = 'Duotone'
  s.homepage       = 'https://github.com/duotone/duotone'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'CoreVideo', 'Metal', 'QuartzCore', 'UIKit'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.{h,m,swift}'
end
