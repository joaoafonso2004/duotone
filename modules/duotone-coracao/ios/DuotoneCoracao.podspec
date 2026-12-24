Pod::Spec.new do |s|
  s.name           = 'DuotoneCoracao'
  s.version        = '1.0.0'
  s.summary        = 'O coracao de guardar, desenhado como forma'
  s.description    = 'O coracao das Liked Songs em CAShapeLayer: nitido em qualquer tamanho, com a animacao no servidor de desenho do iOS.'
  s.author         = 'Duotone'
  s.homepage       = 'https://github.com/duotone/duotone'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'QuartzCore'

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
  }

  s.source_files = '**/*.{h,m,swift}'
end
