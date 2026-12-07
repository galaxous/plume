cask "plume" do
  version "0.5.0"
  sha256 :no_check

  url "https://github.com/galaxous/plume/releases/download/v#{version}/Plume_#{version}_universal.dmg"
  name "Plume"
  desc "Plume — Laravel local and production ops CLI (native / docker-lite / laradock-bridge)"
  homepage "https://github.com/galaxous/plume"

  livecheck do
    url :url
    strategy :github_latest
  end

  depends_on macos: ">= :ventura"

  app "Plume.app"
  binary "#{appdir}/Plume.app/Contents/Resources/plume/bin/plumectl"
  binary "#{appdir}/Plume.app/Contents/Resources/plume/bin/plumectl", target: "plume"

  zap trash: [
    "~/.config/plume",
  ]
end
